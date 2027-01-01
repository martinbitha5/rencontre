-- 124 : e-mail « Content de te retrouver » à chaque reconnexion, avec la date,
-- l'appareil et le lieu approximatif tiré de l'adresse IP (01/01/2027).
--
-- Supabase écrit une ligne dans auth.sessions à chaque vraie connexion (rouvrir
-- l'app ne fait que rafraîchir la session). Un trigger prévient la fonction Edge
-- login-alert par pg_net, qui cherche le lieu et envoie l'e-mail.
-- La connexion passe toujours : une erreur ici n'est qu'un avertissement.

create table if not exists public.login_alerts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  ip         inet,
  user_agent text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index if not exists login_alerts_user_idx on public.login_alerts (user_id, created_at desc);
create index if not exists login_alerts_created_idx on public.login_alerts (created_at);
alter table public.login_alerts enable row level security;
revoke all on public.login_alerts from public, anon, authenticated;
grant select, update on public.login_alerts to service_role;

create or replace function public.on_session_login_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_user   record;
  v_id     bigint;
  v_url    text;
  v_secret text;
begin
  select u.email, u.created_at, u.last_sign_in_at into v_user
    from auth.users u where u.id = new.user_id;
  -- Ni compte sans e-mail, ni inscription en cours : on ne « retrouve » que
  -- quelqu'un qui est déjà venu.
  if v_user.email is null or v_user.last_sign_in_at is null
    or v_user.created_at > now() - interval '10 minutes' then return new; end if;

  -- Deux connexions de suite au même endroit : un seul e-mail. Dix par jour au plus.
  if exists (select 1 from public.login_alerts a
              where a.user_id = new.user_id and a.ip is not distinct from new.ip
                and a.created_at > now() - interval '10 minutes')
    or (select count(*) from public.login_alerts a
         where a.user_id = new.user_id and a.created_at > now() - interval '1 day') >= 10
  then return new; end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_secret';
  if v_url is null or v_secret is null then return new; end if;

  -- Les adresses IP ne restent que trente jours.
  delete from public.login_alerts where created_at < now() - interval '30 days';
  insert into public.login_alerts (user_id, ip, user_agent)
    values (new.user_id, new.ip, left(new.user_agent, 300)) returning id into v_id;
  perform net.http_post(
    url := regexp_replace(v_url, '/send-push/?$', '/login-alert'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := jsonb_build_object('id', v_id),
    timeout_milliseconds := 20000);
  return new;
exception when others then
  raise warning 'on_session_login_alert : %', sqlerrm;
  return new;
end $$;
revoke execute on function public.on_session_login_alert() from public, anon, authenticated;

drop trigger if exists on_session_login_alert on auth.sessions;
create trigger on_session_login_alert after insert on auth.sessions
  for each row execute function public.on_session_login_alert();

-- Réserve l'envoi : un second appel avec le même identifiant ne rend rien.
create or replace function public.claim_login_alert(p_id bigint)
returns table (email text, display_name text, ip text, user_agent text, logged_at timestamptz)
language sql security definer set search_path = '' as $$
  with claimed as (
    update public.login_alerts a set sent_at = now()
     where a.id = p_id and a.sent_at is null and a.created_at > now() - interval '1 hour'
    returning a.*)
  select u.email::text, p.display_name, host(c.ip), c.user_agent, c.created_at
    from claimed c
    join auth.users u on u.id = c.user_id
    left join public.profiles p on p.user_id = c.user_id;
$$;
revoke execute on function public.claim_login_alert(bigint) from public, anon, authenticated;
grant execute on function public.claim_login_alert(bigint) to service_role;
