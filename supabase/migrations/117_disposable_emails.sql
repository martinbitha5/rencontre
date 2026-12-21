-- 117 — Adresses e-mail jetables refusées à l'inscription (21/12/2026).
--
-- Des comptes s'inscrivaient avec des boîtes temporaires (micepay521@acebote.com) :
-- une adresse qui disparaît au bout de quelques minutes, impossible à
-- recontacter, idéale pour multiplier les faux profils.
--
-- Trois défenses :
--   1. blocked_email_domains : les domaines jetables connus (listes publiques
--      disposable-email-domains, burner-email-providers et fakefilter, chargées
--      par la migration 118), et ceux que la modération ajoute depuis le
--      backoffice. Un sous-domaine d'un domaine bloqué l'est aussi.
--   2. email_domain_mx : les serveurs de mail (MX) de chaque domaine vu à
--      l'inscription, relevés par la fonction auth-email-code. Ces services
--      changent de nom de domaine sans arrêt mais gardent les mêmes serveurs :
--      un domaine inconnu dont un MX est aussi celui d'un domaine bloqué par la
--      modération est bloqué à son tour (source 'mx'). Les MX des grands
--      fournisseurs (Google, Microsoft, Zoho, OVH…) ne servent jamais de
--      signature.
--   3. Un trigger sur auth.users refuse la création d'un compte (ou le passage
--      à une adresse) dont le domaine est bloqué, quel que soit le chemin
--      (fonction Edge, appel direct à Supabase Auth, connexion Google ou Apple).
--
-- Les comptes déjà inscrits ne sont pas touchés : le contrôle ne joue qu'à la
-- création et au changement d'adresse.

create table if not exists public.blocked_email_domains (
  domain     text primary key check (domain = lower(domain) and domain ~ '^[a-z0-9][a-z0-9.-]*\.[a-z0-9-]+$'),
  source     text not null default 'list' check (source in ('list', 'admin', 'mx')),
  note       text,
  created_at timestamptz not null default now(),
  created_by uuid
);

create table if not exists public.email_domain_mx (
  domain     text primary key,
  mx         text[] not null default '{}',
  checked_at timestamptz not null default now()
);

create index if not exists email_domain_mx_mx_idx on public.email_domain_mx using gin (mx);

alter table public.blocked_email_domains enable row level security;
alter table public.email_domain_mx enable row level security;
revoke all on public.blocked_email_domains from anon, authenticated;
revoke all on public.email_domain_mx from anon, authenticated;

-- Grands fournisseurs : jamais bloqués, et leurs MX ne servent pas de
-- signature (des millions de domaines légitimes les partagent).
create or replace function public.email_domain_is_major(p_domain text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_domain = any (array[
    'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.fr', 'yahoo.co.uk', 'ymail.com',
    'rocketmail.com', 'hotmail.com', 'hotmail.fr', 'outlook.com', 'outlook.fr',
    'live.com', 'live.fr', 'msn.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com',
    'gmx.com', 'gmx.fr', 'gmx.net', 'proton.me', 'protonmail.com', 'pm.me',
    'yandex.com', 'yandex.ru', 'mail.ru', 'orange.fr', 'free.fr', 'laposte.net',
    'sfr.fr', 'wanadoo.fr', 'privaterelay.appleid.com', 'zoho.com', 'mail.com'
  ]);
$$;

create or replace function public.mx_is_shared_provider(p_host text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_host ~ ('(^|\.)(google\.com|googlemail\.com|outlook\.com|hotmail\.com|'
    || 'yahoodns\.net|icloud\.com|me\.com|zoho\.(com|eu|in)|zohomail\.com|protonmail\.ch|'
    || 'proton\.me|ovh\.net|secureserver\.net|privateemail\.com|registrar-servers\.com|'
    || 'mailgun\.org|sendgrid\.net|amazonaws\.com|messagingengine\.com|mimecast\.com|'
    || 'pphosted\.com|gandi\.net|hostinger\.com|titan\.email|yandex\.(net|ru)|mail\.ru|'
    || 'gmx\.net|web\.de|orange\.fr|ionos\.(com|fr|de)|one\.com|improvmx\.com|'
    || 'forwardemail\.net|cloudflare\.net|emailsrvr\.com|mailchannels\.net|'
    || 'hostgator\.com|bluehost\.com|kundenserver\.de|1and1\.com)$');
$$;

-- 'a.b.exemple.com' -> {a.b.exemple.com, b.exemple.com, exemple.com}
create or replace function public.email_domain_suffixes(p_domain text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(array_to_string(s.parts[i:s.n], '.') order by i), '{}')
  from (select string_to_array(p_domain, '.') as parts,
               cardinality(string_to_array(p_domain, '.')) as n) s,
       generate_series(1, greatest(s.n - 1, 0)) as i;
$$;

create or replace function public.email_domain_normalize(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(trim(trailing '.' from lower(btrim(
    case when position('@' in coalesce(p_value, '')) > 0
         then split_part(p_value, '@', 2) else coalesce(p_value, '') end))), '');
$$;

create or replace function public.email_domain_blocked(p_domain text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d text := public.email_domain_normalize(p_domain);
begin
  if d is null or position('.' in d) = 0 or public.email_domain_is_major(d) then
    return false;
  end if;

  if exists (select 1 from public.blocked_email_domains b
             where b.domain = any (public.email_domain_suffixes(d))) then
    return true;
  end if;

  -- Signature MX : un serveur de mail de ce domaine est celui d'un domaine
  -- bloqué par la modération (ou appris ainsi), ou appartient lui-même à un
  -- domaine jetable connu (mx.yopmail.com).
  return exists (
    select 1
    from public.email_domain_mx m, unnest(m.mx) as h
    where m.domain = d
      and not public.mx_is_shared_provider(h)
      and (
        exists (select 1
                from public.blocked_email_domains b
                join public.email_domain_mx bm on bm.domain = b.domain
                where b.source in ('admin', 'mx') and b.domain <> d and h = any (bm.mx))
        or exists (select 1 from public.blocked_email_domains b
                   where b.domain = any (public.email_domain_suffixes(h)))
      )
  );
end;
$$;

revoke execute on function public.email_domain_blocked(text) from public, anon, authenticated;

-- Appelée par la fonction Edge auth-email-code avant de créer un compte.
-- p_mx : serveurs de mail relevés (null si la résolution DNS a échoué, tableau
-- vide si le domaine n'a pas de MX). Réponses : 'blocked', 'no_mx', 'ok'.
create or replace function public.signup_email_check(p_email text, p_mx text[] default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  d text := public.email_domain_normalize(p_email);
  v_mx text[];
begin
  if d is null or position('.' in d) = 0 then
    return 'no_mx';
  end if;

  if p_mx is not null then
    select coalesce(array_agg(distinct x), '{}') into v_mx
    from (select public.email_domain_normalize(m) as x
          from unnest(p_mx[1:10]) as m) s
    where x is not null and length(x) <= 253;
    insert into public.email_domain_mx (domain, mx, checked_at)
    values (d, v_mx, now())
    on conflict (domain) do update set mx = excluded.mx, checked_at = excluded.checked_at;
  end if;

  if public.email_domain_blocked(d) then
    if not exists (select 1 from public.blocked_email_domains b
                   where b.domain = any (public.email_domain_suffixes(d))) then
      insert into public.blocked_email_domains (domain, source, note)
      values (d, 'mx', 'Même serveur de mail qu''un domaine jetable bloqué')
      on conflict (domain) do nothing;
    end if;
    return 'blocked';
  end if;

  if v_mx is not null and cardinality(v_mx) = 0 and not public.email_domain_is_major(d) then
    return 'no_mx';
  end if;
  return 'ok';
end;
$$;

revoke execute on function public.signup_email_check(text, text[]) from public, anon, authenticated;
grant execute on function public.signup_email_check(text, text[]) to service_role;

-- Dernier rempart, quel que soit le chemin de création du compte.
create or replace function public.auth_users_block_disposable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null
     and (tg_op = 'INSERT' or new.email is distinct from old.email)
     and public.email_domain_blocked(new.email) then
    raise exception 'disposable_email' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists auth_users_block_disposable on auth.users;
create trigger auth_users_block_disposable
  before insert or update of email on auth.users
  for each row execute function public.auth_users_block_disposable();

-- Backoffice : bloquer le domaine d'une adresse (fiche d'un membre).
create or replace function public.admin_block_email_domain(p_value text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
  d text := public.email_domain_normalize(p_value);
  v_accounts integer;
begin
  if d is null or d !~ '^[a-z0-9][a-z0-9.-]*\.[a-z0-9-]+$' then
    raise exception 'invalid_domain';
  end if;
  if public.email_domain_is_major(d) then
    raise exception 'major_provider';
  end if;

  insert into public.blocked_email_domains (domain, source, note, created_by)
  values (d, 'admin', nullif(btrim(coalesce(p_note, '')), ''), v_admin)
  on conflict (domain) do update
    set source = 'admin', note = coalesce(excluded.note, public.blocked_email_domains.note),
        created_by = excluded.created_by;

  select count(*) into v_accounts from auth.users u
  where public.email_domain_normalize(u.email) = d;

  perform public.log_admin_action(v_admin, 'email_domain_blocked', null, p_note,
    'email_domain', d, jsonb_build_object('accounts', v_accounts));

  return jsonb_build_object('ok', true, 'domain', d, 'accounts', v_accounts);
end;
$$;

create or replace function public.admin_unblock_email_domain(p_value text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('admin');
  d text := public.email_domain_normalize(p_value);
begin
  delete from public.blocked_email_domains where domain = d;
  perform public.log_admin_action(v_admin, 'email_domain_unblocked', null, null,
    'email_domain', d, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'domain', d);
end;
$$;

revoke execute on function public.admin_block_email_domain(text, text) from public, anon;
revoke execute on function public.admin_unblock_email_domain(text) from public, anon;
grant execute on function public.admin_block_email_domain(text, text) to authenticated;
grant execute on function public.admin_unblock_email_domain(text) to authenticated;

-- Le domaine signalé le 21/12/2026, absent des listes publiques.
insert into public.blocked_email_domains (domain, source, note)
values ('acebote.com', 'admin', 'Boîte jetable vue à l''inscription le 21/12/2026')
on conflict (domain) do update set source = 'admin', note = excluded.note;
