-- 127 — Journal d'audit : masquer les actions des propriétaires
--
-- Demande de l'owner : dans le journal des actions du backoffice, ne plus
-- faire apparaître les actions faites par un compte « owner », tout en gardant
-- visibles celles des « admin » et des « moderator ». Ainsi l'équipe voit le
-- travail de modération de chacun, mais pas celui du propriétaire.
--
-- Choix technique : on NE touche PAS à la table moderation_actions ni à
-- log_admin_action. Chaque action continue d'être écrite (la ligne d'audit
-- existe toujours en base). On filtre seulement à la LECTURE, dans
-- admin_list_audit : une action dont l'auteur est aujourd'hui owner est
-- retirée de la liste et du total. Rien n'est supprimé, le filtre est donc
-- réversible : il suffit de rejouer la version 022 de cette fonction pour
-- tout réafficher.
--
-- « owner » se lit sur le rôle ACTUEL de l'auteur dans admin_users. Si un
-- compte cesse d'être owner, ses anciennes actions réapparaissent.

create or replace function public.admin_list_audit(
  p_limit  integer default 100,
  p_offset integer default 0,
  p_action text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
  v_lim   integer := least(greatest(coalesce(p_limit, 100), 1), 300);
  v_off   integer := greatest(coalesce(p_offset, 0), 0);
  v_out   jsonb;
begin
  with base as (
    select a.* from public.moderation_actions a
    where (p_action is null or p_action = '' or a.action = p_action)
      -- On masque les actions dont l'auteur est aujourd'hui propriétaire.
      and not exists (
        select 1 from public.admin_users au
        where au.user_id = a.actor_id and au.role = 'owner'
      )
  ),
  page as (
    select b.*, row_number() over (order by b.created_at desc) as rn
    from base b order by b.created_at desc limit v_lim offset v_off
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'id', pg.id,
      'created_at', pg.created_at,
      'action', pg.action,
      'actor', coalesce(pg.actor_email, 'compte supprime'),
      'reason', pg.reason,
      'target_type', pg.target_type,
      'target_id', pg.target_id,
      'target_user_id', pg.target_user_id,
      'target_name', (select p.display_name from public.profiles p where p.user_id = pg.target_user_id),
      'metadata', pg.metadata
    ) order by pg.rn), '[]'::jsonb)
  ) into v_out
  from page pg;

  return coalesce(v_out, jsonb_build_object('total', 0, 'items', '[]'::jsonb));
end;
$$;
