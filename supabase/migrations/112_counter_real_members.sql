-- ---------------------------------------------------------------------------
-- 112 : le compteur du site affiche les vrais utilisateurs (17/12/2026)
--
-- L'app est en ligne : la page d'accueil ne montre plus la liste d'attente
-- mais les membres de Zola. « Vrai utilisateur » = un profil terminé
-- (is_onboarded) et non banni. Les comptes ouverts puis abandonnés avant la
-- fin de l'inscription et les comptes bannis ne comptent pas.
--
-- Le site ne fait que LIRE : public_counter() est en lecture seule (stable,
-- un seul select), ne renvoie qu'un nombre et le mode, et c'est la seule
-- chose que la clé publique peut appeler ici. site_settings reste fermée.
-- ---------------------------------------------------------------------------

create or replace function public.public_counter()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mode  text;
  v_count bigint;
begin
  select value into v_mode from public.site_settings where key = 'counter_mode';
  v_mode := coalesce(v_mode, 'waitlist');

  if v_mode = 'members' then
    select count(*) into v_count
      from public.profiles p
     where p.is_onboarded
       and not p.is_banned;
  else
    v_mode := 'waitlist';
    select count(*) into v_count from public.waitlist;
  end if;

  return jsonb_build_object('mode', v_mode, 'count', v_count);
end;
$$;

comment on function public.public_counter() is
  'Chiffre de la page d''accueil, en lecture seule : membres réels (profil terminé, non banni) ou inscrits en liste d''attente, selon site_settings.counter_mode.';

revoke execute on function public.public_counter() from public;
grant execute on function public.public_counter() to anon, authenticated;

update public.site_settings
   set value = 'members', updated_at = now()
 where key = 'counter_mode';
