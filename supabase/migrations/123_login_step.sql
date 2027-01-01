-- ---------------------------------------------------------------------------
-- 123 : connexion par e-mail, mot de passe d'abord (01/01/2027).
--
-- Un compte qui a un mot de passe doit voir tout de suite le champ du mot de
-- passe, sans qu'un code parte. Les autres (pas de compte, compte Google,
-- compte créé par code) reçoivent un code comme avant.
--
-- La fonction Edge auth-email-code appelle auth_login_step avant
-- auth_code_allow. Une réponse sans envoi (password, not_found) ne compte
-- plus dans la limite de l'adresse e-mail : sinon « Recevoir un code », ou
-- « Créer un compte » juste après « Aucun compte trouvé », répondait
-- « Attends une minute ». Elle compte toujours dans la limite par adresse IP,
-- pour qu'on ne puisse pas tester des e-mails en masse.
--
--   'password'   le compte a un mot de passe : le demander, rien n'est envoyé ;
--   'not_found'  aucun compte, et la création n'est pas demandée ;
--   'too_many'   plus de 30 demandes en une heure depuis la même adresse IP ;
--   'code'       continuer vers l'envoi du code (limites de auth_code_allow).
--
-- p_password vaut faux pour les versions de l'app qui ne connaissent pas
-- l'étape du mot de passe, et quand la personne demande elle-même un code.
-- ---------------------------------------------------------------------------

create or replace function public.auth_login_step(
  p_email text, p_ip text, p_create boolean, p_password boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email  text := lower(btrim(coalesce(p_email, '')));
  v_found  boolean;
  v_has_pw boolean;
  v_banned boolean;
  v_step   text;
begin
  select true, coalesce(u.encrypted_password, '') <> '', coalesce(u.banned_until > now(), false)
    into v_found, v_has_pw, v_banned
    from auth.users u
   where lower(u.email) = v_email and u.deleted_at is null
   limit 1;

  if v_found is null and not coalesce(p_create, false) then
    v_step := 'not_found';
  elsif v_has_pw and not v_banned and coalesce(p_password, false) then
    v_step := 'password';
  else
    return 'code';
  end if;

  if p_ip is not null and (select count(*) from public.auth_code_requests r
       where r.ip = p_ip and r.created_at > now() - interval '1 hour') >= 30 then
    return 'too_many';
  end if;

  -- Empreinte distincte de celle des codes : voir l'en-tête.
  insert into public.auth_code_requests (email_hash, ip)
  values (encode(extensions.digest('check:' || v_email, 'sha256'), 'hex'), p_ip);
  return v_step;
end;
$$;

revoke all on function public.auth_login_step(text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.auth_login_step(text, text, boolean, boolean) to service_role;
