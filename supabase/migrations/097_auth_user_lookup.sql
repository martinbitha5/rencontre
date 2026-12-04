-- ---------------------------------------------------------------------------
-- 097 : retrouver un compte par son adresse, pour la fonction Edge
-- auth-email-code (01/12/2026). Réservée au service_role : jamais exposée à
-- l'app ni au site.
-- ---------------------------------------------------------------------------

create or replace function public.auth_user_by_email(p_email text)
returns table (user_id uuid, banned boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, (u.banned_until is not null and u.banned_until > now())
    from auth.users u
   where lower(u.email) = lower(btrim(p_email))
     and u.deleted_at is null
   limit 1;
$$;

revoke all on function public.auth_user_by_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_by_email(text) to service_role;
