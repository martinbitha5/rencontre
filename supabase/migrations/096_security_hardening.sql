-- ---------------------------------------------------------------------------
-- 096 : durcissement de sécurité (01/12/2026), sur le modèle du cahier de
-- sécurité du projet bnpl.
--
-- 1. Secret des notifications push. Il était écrit en clair dans le code et
--    dans les migrations 007 et 055, or le dépôt GitHub est public : n'importe
--    qui pouvait appeler send-push et envoyer de fausses notifications. Il ne
--    vit plus que dans le coffre (Vault). La fonction Edge le lit par
--    push_config() (réservée au service_role). La valeur a été remplacée
--    après le déploiement ; l'ancienne ne marche plus.
-- 2. profiles_incognito_expiry passait le secret en clair : elle passe
--    désormais par send_push_event(), qui lit le coffre.
-- 3. Fonctions de déclencheur : plus appelables par l'API (anon,
--    authenticated). Elles restent déclenchées normalement par la base.
-- 4. Codes de connexion par e-mail : les demandes passent par la fonction
--    Edge auth-email-code, qui les limite ici (par adresse et par adresse
--    IP) et envoie l'e-mail avec l'adresse IP et le lieu de la demande.
-- ---------------------------------------------------------------------------

-- ---------- 1. Secret push lu depuis le coffre ----------
create or replace function public.push_config()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'push_secret' limit 1;
$$;

revoke all on function public.push_config() from public, anon, authenticated;
grant execute on function public.push_config() to service_role;

-- ---------- 2. Incognito : plus de secret en clair ----------
create or replace function public.profiles_incognito_expiry()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_until timestamptz;
  v_reminded timestamptz;
begin
  if not new.incognito then return new; end if;
  if coalesce(public.economy_value('free_mode'), 0) = 1 then return new; end if;

  select incognito_until, incognito_reminded_for
    into v_until, v_reminded
  from public.entitlements where user_id = new.user_id;

  if v_until is null or v_until <= now() then
    new.incognito := false;
    perform public.send_push_event(
      jsonb_build_object('type', 'incognito_ended', 'user_id', new.user_id)
    );
    return new;
  end if;

  if v_until <= now() + interval '3 days' and v_reminded is distinct from v_until then
    update public.entitlements
    set incognito_reminded_for = v_until, updated_at = now()
    where user_id = new.user_id;
    perform public.send_push_event(jsonb_build_object(
      'type', 'incognito_ending',
      'user_id', new.user_id,
      'until', v_until
    ));
  end if;

  return new;
end $function$;

-- ---------- 3. Fonctions de déclencheur hors de l'API ----------
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

-- ---------- 4. Limites des codes de connexion par e-mail ----------
create table if not exists public.auth_code_requests (
  id         bigint generated always as identity primary key,
  -- Adresse en empreinte (sha256), jamais en clair : la table sert à compter.
  email_hash text not null,
  ip         text,
  country    text,
  created_at timestamptz not null default now()
);

create index if not exists auth_code_requests_email_created
  on public.auth_code_requests (email_hash, created_at desc);
create index if not exists auth_code_requests_ip_created
  on public.auth_code_requests (ip, created_at desc);

alter table public.auth_code_requests enable row level security;
revoke all on public.auth_code_requests from anon, authenticated;

-- Décide si un code peut partir, et note la demande si oui.
--   'ok'        envoyer ;
--   'too_soon'  un code est déjà parti pour cette adresse il y a moins d'une minute ;
--   'too_many'  plus de 5 codes en une heure pour cette adresse, ou plus de
--               30 demandes en une heure depuis la même adresse IP.
-- Le seuil IP est large exprès : en RDC, beaucoup de clients d'un même
-- opérateur sortent par la même adresse.
create or replace function public.auth_code_allow(p_email text, p_ip text, p_country text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(extensions.digest(lower(btrim(coalesce(p_email, ''))), 'sha256'), 'hex');
begin
  if exists (
    select 1 from public.auth_code_requests r
     where r.email_hash = v_hash and r.created_at > now() - interval '60 seconds'
  ) then
    return 'too_soon';
  end if;

  if (select count(*) from public.auth_code_requests r
       where r.email_hash = v_hash and r.created_at > now() - interval '1 hour') >= 5
     or (p_ip is not null and (select count(*) from public.auth_code_requests r
       where r.ip = p_ip and r.created_at > now() - interval '1 hour') >= 30) then
    return 'too_many';
  end if;

  insert into public.auth_code_requests (email_hash, ip, country)
  values (v_hash, p_ip, p_country);

  -- Ménage : on ne garde que 7 jours d'historique.
  delete from public.auth_code_requests where created_at < now() - interval '7 days';
  return 'ok';
end;
$$;

revoke all on function public.auth_code_allow(text, text, text) from public, anon, authenticated;
grant execute on function public.auth_code_allow(text, text, text) to service_role;
