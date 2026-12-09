-- Zola : espace partenaire (09/12/2026)
--
-- « Devenir partenaire » sur le site ouvre une inscription (e-mail + mot de
-- passe, Supabase Auth). Le partenaire dépose un dossier (lieu, ville,
-- contact). Le dossier reste en attente jusqu'à sa validation par l'équipe
-- dans le backoffice. Une fois validé, le partenaire voit ses soirées,
-- télécharge l'affiche avec le code QR, suit ses chiffres et demande une
-- nouvelle soirée. C'est l'équipe qui crée la soirée à partir de la demande :
-- un partenaire ne crée ni ne modifie jamais une ligne de `events` lui-même.
--
-- Règles :
--   - aucune écriture directe : RLS activée sans policy pour les partenaires,
--     tout passe par des RPC security definer ;
--   - un partenaire ne voit QUE des chiffres agrégés de ses soirées, jamais
--     l'identité des participants (application de rencontre : savoir qui est
--     venu à une soirée est une donnée personnelle sensible) ;
--   - chaque décision de l'équipe est journalisée (log_admin_action).
--
-- Un compte partenaire est un compte Supabase Auth comme un autre : le
-- trigger handle_new_user lui crée aussi un profil vide (non onboardé, donc
-- invisible dans les fils). Une personne déjà inscrite sur l'app peut se
-- servir du même compte pour son espace partenaire.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.partners (
  user_id         uuid primary key references auth.users(id) on delete cascade,
  venue_name      text not null check (char_length(venue_name) between 2 and 100),
  venue_type      text not null check (venue_type in ('bar','restaurant','club','hotel','salle','marque','organisateur','autre')),
  country         text not null default 'CD' check (country in ('CD','CG')),
  city            text not null check (char_length(city) between 2 and 60),
  address         text check (address is null or char_length(address) <= 200),
  contact_name    text not null check (char_length(contact_name) between 2 and 80),
  phone           text not null check (char_length(phone) between 6 and 30),
  website         text check (website is null or char_length(website) <= 200),
  description     text check (description is null or char_length(description) <= 1000),
  expected_guests int check (expected_guests is null or expected_guests between 1 and 100000),
  status          text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  -- Motif lisible par le partenaire (refus, suspension, précision demandée).
  review_note     text check (review_note is null or char_length(review_note) <= 500),
  reviewed_by     uuid references auth.users(id) on delete set null,
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists partners_status_idx on public.partners (status, created_at desc);
alter table public.partners enable row level security;
revoke all on public.partners from anon, authenticated;

alter table public.events
  add column if not exists partner_id uuid references public.partners(user_id) on delete set null;
create index if not exists events_partner_idx on public.events (partner_id) where partner_id is not null;

create table if not exists public.partner_event_requests (
  id              uuid primary key default gen_random_uuid(),
  partner_id      uuid not null references public.partners(user_id) on delete cascade,
  name            text not null check (char_length(name) between 2 and 80),
  starts_at       timestamptz not null,
  ends_at         timestamptz,
  expected_guests int check (expected_guests is null or expected_guests between 1 and 100000),
  price           int not null default 0 check (price >= 0 and price <= 10000000),
  currency        text not null default 'CDF' check (currency in ('CDF','XAF')),
  notes           text check (notes is null or char_length(notes) <= 1000),
  status          text not null default 'pending' check (status in ('pending','created','declined','cancelled')),
  event_id        uuid references public.events(id) on delete set null,
  admin_note      text check (admin_note is null or char_length(admin_note) <= 500),
  handled_by      uuid references auth.users(id) on delete set null,
  handled_at      timestamptz,
  created_at      timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index if not exists partner_event_requests_partner_idx
  on public.partner_event_requests (partner_id, created_at desc);
create index if not exists partner_event_requests_status_idx
  on public.partner_event_requests (status, created_at desc);
alter table public.partner_event_requests enable row level security;
revoke all on public.partner_event_requests from anon, authenticated;

drop trigger if exists partners_updated_at on public.partners;
create trigger partners_updated_at before update on public.partners
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Aides internes
-- ---------------------------------------------------------------------------

-- Texte nettoyé : espaces retirés, vide => null.
create or replace function public.partner_clean(p text)
returns text language sql immutable set search_path = '' as $$
  select nullif(btrim(coalesce(p, '')), '');
$$;

-- Chiffres agrégés d'une soirée, sans aucune identité. Même méthode de
-- calcul que admin_event_stats (056) pour que le partenaire et l'équipe
-- lisent les mêmes nombres.
create or replace function public.partner_event_numbers(p_event uuid)
returns jsonb language plpgsql security definer set search_path = '' stable as $$
declare
  v_event record;
  v_until timestamptz;
begin
  select id, created_at, ends_at into v_event from public.events where id = p_event;
  if v_event.id is null then return null; end if;
  v_until := least(coalesce(v_event.ends_at, now()), now());
  return jsonb_build_object(
    'entries', (select count(*) from public.event_attendees a where a.event_id = p_event),
    'verified', (
      select count(*) from public.event_attendees a
      join public.profiles p on p.user_id = a.user_id
      where a.event_id = p_event and p.is_verified
    ),
    'likes', (
      select count(*) from public.swipes s
      where s.liked
        and s.created_at >= v_event.created_at and s.created_at <= v_until
        and exists (select 1 from public.event_attendees a where a.event_id = p_event and a.user_id = s.swiper_id)
        and exists (select 1 from public.event_attendees a where a.event_id = p_event and a.user_id = s.target_id)
    ),
    'matches', (
      select count(*) from public.matches m
      where m.created_at >= v_event.created_at and m.created_at <= v_until
        and exists (select 1 from public.event_attendees a where a.event_id = p_event and a.user_id = m.user_a)
        and exists (select 1 from public.event_attendees a where a.event_id = p_event and a.user_id = m.user_b)
    ),
    'revenue', coalesce((
      select sum(o.amount_cdf) from public.payment_orders o
      where o.kind = 'event' and o.status = 'success' and o.item_id = p_event::text
    ), 0),
    -- Entrées par heure (heure de Kinshasa), pour la courbe de fréquentation.
    'by_hour', coalesce((
      select jsonb_agg(jsonb_build_object('hour', x.h, 'n', x.n) order by x.h)
      from (
        select date_trunc('hour', a.created_at at time zone 'Africa/Kinshasa') as h, count(*) as n
        from public.event_attendees a where a.event_id = p_event
        group by 1
      ) x
    ), '[]'::jsonb)
  );
end $$;
revoke execute on function public.partner_event_numbers(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Côté partenaire
-- ---------------------------------------------------------------------------

-- Mon dossier (null si aucun).
create or replace function public.partner_me()
returns jsonb language sql security definer set search_path = '' stable as $$
  select to_jsonb(p) - 'reviewed_by'
  from public.partners p where p.user_id = (select auth.uid());
$$;

-- Déposer ou corriger son dossier. Possible tant qu'il n'est pas validé :
-- un dossier refusé redevient « en attente » quand on le renvoie. Un
-- partenaire validé ne peut corriger que ses coordonnées (contact, téléphone,
-- adresse, site, présentation) sans repasser en attente.
create or replace function public.partner_apply(
  p_venue_name text, p_venue_type text, p_country text, p_city text,
  p_contact_name text, p_phone text,
  p_address text default null, p_website text default null,
  p_description text default null, p_expected_guests int default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_cur text;
begin
  if v_me is null then raise exception 'not_authenticated' using errcode = '42501'; end if;

  select status into v_cur from public.partners where user_id = v_me for update;

  if v_cur = 'suspended' then
    raise exception 'partner_suspended' using errcode = '42501';
  elsif v_cur = 'approved' then
    update public.partners set
      contact_name = coalesce(public.partner_clean(p_contact_name), contact_name),
      phone        = coalesce(public.partner_clean(p_phone), phone),
      address      = public.partner_clean(p_address),
      website      = public.partner_clean(p_website),
      description  = public.partner_clean(p_description)
    where user_id = v_me;
  elsif v_cur is null then
    insert into public.partners (user_id, venue_name, venue_type, country, city, address,
      contact_name, phone, website, description, expected_guests)
    values (v_me, public.partner_clean(p_venue_name), p_venue_type, coalesce(p_country, 'CD'),
      public.partner_clean(p_city), public.partner_clean(p_address),
      public.partner_clean(p_contact_name), public.partner_clean(p_phone),
      public.partner_clean(p_website), public.partner_clean(p_description), p_expected_guests);
  else
    update public.partners set
      venue_name = public.partner_clean(p_venue_name), venue_type = p_venue_type,
      country = coalesce(p_country, 'CD'), city = public.partner_clean(p_city),
      address = public.partner_clean(p_address), contact_name = public.partner_clean(p_contact_name),
      phone = public.partner_clean(p_phone), website = public.partner_clean(p_website),
      description = public.partner_clean(p_description), expected_guests = p_expected_guests,
      status = 'pending'
    where user_id = v_me;
  end if;

  return public.partner_me();
end $$;

-- Mes soirées, avec leurs chiffres. Réservé aux partenaires validés : le
-- code QR n'est remis qu'à eux.
create or replace function public.partner_events()
returns jsonb language plpgsql security definer set search_path = '' stable as $$
declare
  v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.partners where user_id = v_me and status = 'approved') then
    raise exception 'partner_not_approved' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'name', e.name, 'qr_token', e.qr_token,
      'is_active', e.is_active, 'ends_at', e.ends_at, 'created_at', e.created_at,
      'price', e.price_cdf, 'currency', e.currency,
      'open', e.is_active and (e.ends_at is null or e.ends_at > now()),
      'numbers', public.partner_event_numbers(e.id)
    ) order by e.created_at desc)
    from public.events e where e.partner_id = v_me
  ), '[]'::jsonb);
end $$;

-- Demander une nouvelle soirée. Au plus 5 demandes en attente à la fois.
create or replace function public.partner_request_event(
  p_name text, p_starts_at timestamptz, p_ends_at timestamptz default null,
  p_expected_guests int default null, p_price int default 0,
  p_currency text default null, p_notes text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_partner record;
  v_row public.partner_event_requests;
begin
  select * into v_partner from public.partners where user_id = v_me;
  if v_partner.user_id is null or v_partner.status <> 'approved' then
    raise exception 'partner_not_approved' using errcode = '42501';
  end if;
  if p_starts_at is null or p_starts_at < now() - interval '1 hour' then
    raise exception 'invalid_date';
  end if;
  if (select count(*) from public.partner_event_requests
      where partner_id = v_me and status = 'pending') >= 5 then
    raise exception 'too_many_pending';
  end if;

  insert into public.partner_event_requests
    (partner_id, name, starts_at, ends_at, expected_guests, price, currency, notes)
  values (v_me, public.partner_clean(p_name), p_starts_at, p_ends_at, p_expected_guests,
    greatest(coalesce(p_price, 0), 0),
    coalesce(p_currency, case when v_partner.country = 'CG' then 'XAF' else 'CDF' end),
    public.partner_clean(p_notes))
  returning * into v_row;
  return to_jsonb(v_row) - 'handled_by';
end $$;

create or replace function public.partner_requests()
returns jsonb language sql security definer set search_path = '' stable as $$
  select coalesce(jsonb_agg(to_jsonb(r) - 'handled_by' order by r.created_at desc), '[]'::jsonb)
  from public.partner_event_requests r where r.partner_id = (select auth.uid());
$$;

create or replace function public.partner_cancel_request(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.partner_event_requests set status = 'cancelled'
  where id = p_id and partner_id = (select auth.uid()) and status = 'pending';
  if not found then raise exception 'introuvable'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Côté équipe (backoffice)
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_partners(p_status text default null)
returns jsonb language plpgsql security definer set search_path = '' stable as $$
declare
  v_admin uuid := public.require_admin();
begin
  return jsonb_build_object(
    'counts', (
      select jsonb_build_object(
        'pending', count(*) filter (where status = 'pending'),
        'approved', count(*) filter (where status = 'approved'),
        'rejected', count(*) filter (where status = 'rejected'),
        'suspended', count(*) filter (where status = 'suspended'),
        'requests', (select count(*) from public.partner_event_requests where status = 'pending'))
      from public.partners),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id, 'email', u.email,
        'venue_name', p.venue_name, 'venue_type', p.venue_type, 'country', p.country,
        'city', p.city, 'address', p.address, 'contact_name', p.contact_name,
        'phone', p.phone, 'website', p.website, 'description', p.description,
        'expected_guests', p.expected_guests, 'status', p.status,
        'review_note', p.review_note, 'reviewed_at', p.reviewed_at,
        'reviewer_email', (select r.email from auth.users r where r.id = p.reviewed_by),
        'created_at', p.created_at, 'updated_at', p.updated_at,
        'events', (select count(*) from public.events e where e.partner_id = p.user_id),
        'pending_requests', (select count(*) from public.partner_event_requests q
                             where q.partner_id = p.user_id and q.status = 'pending')
      ) order by (p.status = 'pending') desc, p.created_at desc)
      from public.partners p
      join auth.users u on u.id = p.user_id
      where p_status is null or p.status = p_status
    ), '[]'::jsonb)
  );
end $$;

-- Valider, refuser, suspendre ou remettre en attente un dossier.
create or replace function public.admin_review_partner(p_user uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := public.require_admin('admin');
  v_old text;
begin
  if p_status not in ('pending','approved','rejected','suspended') then
    raise exception 'invalid_status';
  end if;
  if p_status in ('rejected','suspended') and public.partner_clean(p_note) is null then
    raise exception 'note_required';
  end if;
  select status into v_old from public.partners where user_id = p_user for update;
  if v_old is null then raise exception 'introuvable'; end if;

  update public.partners set
    status = p_status,
    review_note = public.partner_clean(p_note),
    reviewed_by = v_admin,
    reviewed_at = now()
  where user_id = p_user;

  perform public.log_admin_action(v_admin, 'partner_' || p_status, null, public.partner_clean(p_note),
    'partner', p_user::text, jsonb_build_object('from', v_old, 'to', p_status));
end $$;

create or replace function public.admin_list_partner_requests(p_status text default 'pending')
returns jsonb language plpgsql security definer set search_path = '' stable as $$
declare
  v_admin uuid := public.require_admin();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'partner_id', r.partner_id, 'venue_name', p.venue_name, 'city', p.city,
      'country', p.country, 'contact_name', p.contact_name, 'phone', p.phone,
      'email', (select u.email from auth.users u where u.id = r.partner_id),
      'name', r.name, 'starts_at', r.starts_at, 'ends_at', r.ends_at,
      'expected_guests', r.expected_guests, 'price', r.price, 'currency', r.currency,
      'notes', r.notes, 'status', r.status, 'event_id', r.event_id,
      'admin_note', r.admin_note, 'handled_at', r.handled_at, 'created_at', r.created_at
    ) order by r.starts_at)
    from public.partner_event_requests r
    join public.partners p on p.user_id = r.partner_id
    where p_status is null or r.status = p_status
  ), '[]'::jsonb);
end $$;

-- Traiter une demande : « create » crée la soirée (rattachée au partenaire)
-- avec le nom, le prix, la monnaie et la fin indiqués, éventuellement
-- corrigés par l'équipe ; « decline » la refuse avec un motif.
create or replace function public.admin_handle_partner_request(
  p_id uuid, p_action text, p_note text default null,
  p_name text default null, p_price int default null, p_ends_at timestamptz default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := public.require_admin();
  v_req public.partner_event_requests;
  v_event public.events;
begin
  select * into v_req from public.partner_event_requests where id = p_id for update;
  if v_req.id is null then raise exception 'introuvable'; end if;
  if v_req.status <> 'pending' then raise exception 'already_handled'; end if;

  if p_action = 'decline' then
    if public.partner_clean(p_note) is null then raise exception 'note_required'; end if;
    update public.partner_event_requests set status = 'declined',
      admin_note = public.partner_clean(p_note), handled_by = v_admin, handled_at = now()
    where id = p_id;
    perform public.log_admin_action(v_admin, 'partner_request_declined', null, public.partner_clean(p_note),
      'partner_request', p_id::text, jsonb_build_object('partner', v_req.partner_id));
    return null;
  elsif p_action <> 'create' then
    raise exception 'invalid_action';
  end if;

  if not exists (select 1 from public.partners where user_id = v_req.partner_id and status = 'approved') then
    raise exception 'partner_not_approved';
  end if;

  insert into public.events (name, price_cdf, currency, ends_at, created_by, partner_id)
  values (
    coalesce(public.partner_clean(p_name), v_req.name),
    greatest(coalesce(p_price, v_req.price), 0),
    v_req.currency,
    coalesce(p_ends_at, v_req.ends_at),
    v_admin, v_req.partner_id)
  returning * into v_event;

  update public.partner_event_requests set status = 'created', event_id = v_event.id,
    admin_note = public.partner_clean(p_note), handled_by = v_admin, handled_at = now()
  where id = p_id;

  perform public.log_admin_action(v_admin, 'partner_request_created', null, null,
    'event', v_event.id::text, jsonb_build_object('partner', v_req.partner_id, 'request', p_id));
  return to_jsonb(v_event);
end $$;

-- Rattacher une soirée existante à un partenaire validé (ou la détacher).
create or replace function public.admin_set_event_partner(p_event uuid, p_partner uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := public.require_admin();
begin
  if p_partner is not null and not exists (
    select 1 from public.partners where user_id = p_partner and status = 'approved') then
    raise exception 'partner_not_approved';
  end if;
  update public.events set partner_id = p_partner where id = p_event;
  if not found then raise exception 'introuvable'; end if;
  perform public.log_admin_action(v_admin, 'event_partner_set', null, null,
    'event', p_event::text, jsonb_build_object('partner', p_partner));
end $$;

-- ---------------------------------------------------------------------------
-- 5. Droits
-- ---------------------------------------------------------------------------

revoke execute on function public.partner_clean(text) from public, anon;
revoke execute on function public.partner_me() from public, anon;
revoke execute on function public.partner_apply(text, text, text, text, text, text, text, text, text, int) from public, anon;
revoke execute on function public.partner_events() from public, anon;
revoke execute on function public.partner_request_event(text, timestamptz, timestamptz, int, int, text, text) from public, anon;
revoke execute on function public.partner_requests() from public, anon;
revoke execute on function public.partner_cancel_request(uuid) from public, anon;
revoke execute on function public.admin_list_partners(text) from public, anon;
revoke execute on function public.admin_review_partner(uuid, text, text) from public, anon;
revoke execute on function public.admin_list_partner_requests(text) from public, anon;
revoke execute on function public.admin_handle_partner_request(uuid, text, text, text, int, timestamptz) from public, anon;
revoke execute on function public.admin_set_event_partner(uuid, uuid) from public, anon;

grant execute on function public.partner_me() to authenticated;
grant execute on function public.partner_apply(text, text, text, text, text, text, text, text, text, int) to authenticated;
grant execute on function public.partner_events() to authenticated;
grant execute on function public.partner_request_event(text, timestamptz, timestamptz, int, int, text, text) to authenticated;
grant execute on function public.partner_requests() to authenticated;
grant execute on function public.partner_cancel_request(uuid) to authenticated;
grant execute on function public.admin_list_partners(text) to authenticated;
grant execute on function public.admin_review_partner(uuid, text, text) to authenticated;
grant execute on function public.admin_list_partner_requests(text) to authenticated;
grant execute on function public.admin_handle_partner_request(uuid, text, text, text, int, timestamptz) to authenticated;
grant execute on function public.admin_set_event_partner(uuid, uuid) to authenticated;
