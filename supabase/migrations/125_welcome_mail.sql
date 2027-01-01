-- 125 : e-mail « Bienvenue sur Zola », une seule fois, quand la personne
-- termine son profil, qu'elle soit venue par e-mail, Google ou Apple
-- (01/01/2027).
--
-- is_onboarded passe à vrai à la fin de l'inscription : un trigger prévient la
-- fonction Edge welcome-mail par pg_net. L'inscription aboutit toujours : une
-- erreur ici n'est qu'un avertissement.

create table if not exists public.welcome_mails (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
alter table public.welcome_mails enable row level security;
revoke all on public.welcome_mails from public, anon, authenticated;
grant select, update on public.welcome_mails to service_role;

-- Les membres déjà inscrits n'en recevront pas : leur ligne existe déjà.
insert into public.welcome_mails (user_id)
  select p.user_id from public.profiles p
    join auth.users u on u.id = p.user_id
   where p.is_onboarded
on conflict do nothing;

create or replace function public.on_profile_welcome_mail()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_new    uuid;
  v_url    text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_secret';
  if v_url is null or v_secret is null then return new; end if;

  insert into public.welcome_mails (user_id) values (new.user_id)
    on conflict do nothing returning user_id into v_new;
  if v_new is null then return new; end if;

  perform net.http_post(
    url := regexp_replace(v_url, '/send-push/?$', '/welcome-mail'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := jsonb_build_object('user_id', new.user_id),
    timeout_milliseconds := 20000);
  return new;
exception when others then
  raise warning 'on_profile_welcome_mail : %', sqlerrm;
  return new;
end $$;
revoke execute on function public.on_profile_welcome_mail() from public, anon, authenticated;

drop trigger if exists profiles_welcome_mail_insert on public.profiles;
create trigger profiles_welcome_mail_insert after insert on public.profiles
  for each row when (new.is_onboarded) execute function public.on_profile_welcome_mail();
drop trigger if exists profiles_welcome_mail_update on public.profiles;
create trigger profiles_welcome_mail_update after update of is_onboarded on public.profiles
  for each row when (new.is_onboarded and not old.is_onboarded) execute function public.on_profile_welcome_mail();

-- Réserve l'envoi : un second appel pour la même personne ne rend rien.
create or replace function public.claim_welcome_mail(p_user uuid)
returns table (email text, display_name text, is_verified boolean)
language sql security definer set search_path = '' as $$
  with claimed as (
    update public.welcome_mails w set sent_at = now()
     where w.user_id = p_user and w.sent_at is null and w.created_at > now() - interval '1 hour'
    returning w.user_id)
  select u.email::text, p.display_name, p.is_verified
    from claimed c
    join auth.users u on u.id = c.user_id
    join public.profiles p on p.user_id = c.user_id
   where u.email is not null;
$$;
revoke execute on function public.claim_welcome_mail(uuid) from public, anon, authenticated;
grant execute on function public.claim_welcome_mail(uuid) to service_role;
