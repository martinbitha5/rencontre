-- 126 : e-mails groupés écrits depuis le backoffice (01/01/2027).
--
-- mailings : un envoi (texte, public visé). mailing_recipients : une ligne par
-- personne, avec son jeton de désinscription. mailing_optouts : qui ne veut
-- plus en recevoir. La fonction Edge admin-mailing envoie par petits lots avec
-- claim_mailing_batch() : fermer la page n'envoie rien deux fois, on reprend.
--
-- Le compte Brevo est limité à 300 e-mails par jour, codes de connexion
-- compris : 200 au plus partent en e-mails groupés sur 24 heures.

create table if not exists public.mailings (
  id            bigint generated always as identity primary key,
  request_key   uuid not null unique,
  inactive_days integer not null check (inactive_days between 0 and 365),
  subject       text not null,
  title         text not null,
  body          text not null,
  button        text not null,
  image         text not null check (image in ('retour', 'accueil', 'aucune')),
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);
create table if not exists public.mailing_recipients (
  token      uuid primary key default gen_random_uuid(),
  mailing_id bigint not null references public.mailings (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  updated_at timestamptz not null default now(),
  unique (mailing_id, user_id)
);
create index if not exists mailing_recipients_user_idx on public.mailing_recipients (user_id, updated_at);
create index if not exists mailing_recipients_sent_idx on public.mailing_recipients (updated_at) where status in ('sending', 'sent');
create table if not exists public.mailing_optouts (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists mailings_created_by_idx on public.mailings (created_by);

alter table public.mailings enable row level security;
alter table public.mailing_recipients enable row level security;
alter table public.mailing_optouts enable row level security;
revoke all on public.mailings, public.mailing_recipients, public.mailing_optouts from public, anon, authenticated;
grant select on public.mailings to service_role;
grant select, update on public.mailing_recipients to service_role;

-- Qui peut recevoir : inscription terminée, compte visible, adresse confirmée,
-- pas désinscrit. p_days = 0 : tout le monde ; sinon, pas venu depuis p_days
-- jours.
create or replace function public.mailing_audience(p_days integer)
returns table (user_id uuid, email text, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, u.email::text, p.display_name
    from public.profiles p
    join auth.users u on u.id = p.user_id
   where p.is_onboarded and not p.is_banned and not coalesce(p.shadowbanned, false)
     and p.account_status = 'active'
     and coalesce(u.email, '') <> '' and u.email_confirmed_at is not null
     and not exists (select 1 from public.mailing_optouts o where o.user_id = p.user_id)
     and (p_days = 0 or p.last_active_at < now() - make_interval(days => p_days));
$$;
revoke execute on function public.mailing_audience(integer) from public, anon, authenticated;

-- Une relance aux inactifs laisse 7 jours de repos à qui vient d'en recevoir un.
create or replace function public.mailing_targets(p_days integer)
returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.user_id from public.mailing_audience(p_days) a
   where p_days = 0 or not exists (
     select 1 from public.mailing_recipients r
      where r.user_id = a.user_id and r.status in ('pending', 'sending', 'sent')
        and r.updated_at > now() - interval '7 days');
$$;
revoke execute on function public.mailing_targets(integer) from public, anon, authenticated;

create or replace function public.admin_mailing_counts()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin('admin');
  return (select jsonb_object_agg(d::text, (select count(*) from public.mailing_targets(d)))
            from unnest(array[0, 3, 7, 14, 30]) d);
end $$;

create or replace function public.admin_create_mailing(
  p_key uuid, p_days integer, p_subject text, p_title text, p_body text, p_button text, p_image text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := public.require_admin('admin');
  v_id    bigint;
  v_count integer;
begin
  if btrim(coalesce(p_subject, '')) = '' or btrim(coalesce(p_title, '')) = ''
     or btrim(coalesce(p_body, '')) = '' or btrim(coalesce(p_button, '')) = '' then
    raise exception 'body_required';
  end if;
  insert into public.mailings (request_key, inactive_days, subject, title, body, button, image, created_by)
  values (p_key, p_days, left(btrim(p_subject), 150), left(btrim(p_title), 150),
          left(btrim(p_body), 5000), left(btrim(p_button), 40), p_image, v_admin)
  on conflict (request_key) do nothing returning id into v_id;
  -- Même demande envoyée deux fois : on rend l'envoi déjà créé.
  if v_id is null then
    select m.id into v_id from public.mailings m where m.request_key = p_key;
    return jsonb_build_object('id', v_id);
  end if;

  insert into public.mailing_recipients (mailing_id, user_id)
    select v_id, t from public.mailing_targets(p_days) t;
  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'mailing_empty'; end if;

  perform public.log_admin_action(v_admin, 'mailing_created', null, btrim(p_subject), 'mailing', v_id::text,
    jsonb_build_object('recipients', v_count, 'inactive_days', p_days));
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.admin_list_mailings()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin('admin');
  return coalesce((
    select jsonb_agg(x order by x.id desc) from (
      select m.id, m.inactive_days, m.subject, m.title, m.body, m.button, m.image, m.created_at,
             (select u.email from auth.users u where u.id = m.created_by) as author_email,
             count(r.token) filter (where r.status <> 'skipped') as total,
             count(r.token) filter (where r.status = 'sent') as sent,
             count(r.token) filter (where r.status = 'pending') as pending,
             count(r.token) filter (where r.status = 'failed'
               or (r.status = 'sending' and r.updated_at < now() - interval '10 minutes')) as failed,
             count(r.token) filter (where r.status = 'sent' and p.last_active_at > r.updated_at) as returned
        from public.mailings m
        left join public.mailing_recipients r on r.mailing_id = m.id
        left join public.profiles p on p.user_id = r.user_id
       group by m.id order by m.id desc limit 50) x), '[]'::jsonb);
end $$;

revoke execute on function public.admin_mailing_counts() from public, anon;
revoke execute on function public.admin_create_mailing(uuid, integer, text, text, text, text, text) from public, anon;
revoke execute on function public.admin_list_mailings() from public, anon;
grant execute on function public.admin_mailing_counts() to authenticated;
grant execute on function public.admin_create_mailing(uuid, integer, text, text, text, text, text) to authenticated;
grant execute on function public.admin_list_mailings() to authenticated;

-- Réserve le prochain lot. Qui est revenu, s'est désinscrit ou a quitté Zola
-- entre-temps est passé. Le verrou garde la limite juste si deux envois
-- tournent ensemble.
create or replace function public.claim_mailing_batch(p_id bigint, p_limit integer)
returns table (token uuid, email text, display_name text)
language plpgsql security definer set search_path = '' as $$
declare
  v_days integer;
  v_room integer;
begin
  perform pg_advisory_xact_lock(hashtext('claim_mailing_batch'));
  select m.inactive_days into v_days from public.mailings m where m.id = p_id;
  if v_days is null then return; end if;

  update public.mailing_recipients r set status = 'skipped', updated_at = now()
   where r.mailing_id = p_id and r.status = 'pending'
     and not exists (select 1 from public.mailing_audience(v_days) a where a.user_id = r.user_id);

  select greatest(0, 200 - count(*)) into v_room from public.mailing_recipients r
   where r.status in ('sending', 'sent') and r.updated_at > now() - interval '24 hours';

  return query
  with picked as (
    select r.token from public.mailing_recipients r
     where r.mailing_id = p_id and r.status = 'pending'
     order by r.token limit least(p_limit, v_room)),
  claimed as (
    update public.mailing_recipients r set status = 'sending', updated_at = now()
      from picked where r.token = picked.token
    returning r.token, r.user_id)
  select c.token, a.email, a.display_name
    from claimed c join public.mailing_audience(v_days) a on a.user_id = c.user_id;
end $$;
revoke execute on function public.claim_mailing_batch(bigint, integer) from public, anon, authenticated;
grant execute on function public.claim_mailing_batch(bigint, integer) to service_role;

-- Lien « Ne plus recevoir » des e-mails : le jeton suffit, sans connexion.
create or replace function public.unsubscribe_mailing(p_token uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  select r.user_id into v_user from public.mailing_recipients r where r.token = p_token;
  if v_user is null then return false; end if;
  insert into public.mailing_optouts (user_id) values (v_user) on conflict do nothing;
  return true;
end $$;
revoke execute on function public.unsubscribe_mailing(uuid) from public;
grant execute on function public.unsubscribe_mailing(uuid) to anon, authenticated;
