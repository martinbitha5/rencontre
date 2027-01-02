-- 129 — Page Équipe : masquer le compteur d'actions des propriétaires
--
-- Suite de la 127 (le propriétaire n'apparaît plus dans le journal d'audit).
-- Sur la page Équipe, chaque membre a un compteur « actions sur 30 jours ».
-- Pour un compte « owner », ce compteur est désormais renvoyé à null : le
-- backoffice affiche « — » à la place. Les admins et modérateurs gardent le
-- leur. Rien n'est supprimé : c'est le rôle actuel qui décide, à la lecture.

create or replace function public.admin_list_admins()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', a.user_id,
      'email', (select u.email from auth.users u where u.id = a.user_id),
      'last_sign_in_at', (select u.last_sign_in_at from auth.users u where u.id = a.user_id),
      'full_name', a.full_name,
      'display_name', (select p.display_name from public.profiles p where p.user_id = a.user_id),
      'role', a.role,
      'is_active', a.is_active,
      'created_at', a.created_at,
      'incognito_until', (select e.incognito_until from public.entitlements e where e.user_id = a.user_id),
      'incognito_on', coalesce((select p.incognito from public.profiles p where p.user_id = a.user_id), false),
      -- Compteur masqué pour les propriétaires.
      'actions_30d', case when a.role = 'owner' then null else (
        select count(*) from public.moderation_actions m
        where m.actor_id = a.user_id and m.created_at > now() - interval '30 days'
      ) end
    ) order by a.created_at)
    from public.admin_users a
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_list_admins() from public, anon;
grant execute on function public.admin_list_admins() to authenticated;
