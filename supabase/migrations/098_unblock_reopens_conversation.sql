-- 098 : débloquer rouvre la conversation que le blocage avait fermée.
--
-- Constat (07/12/2026) : un compte avait bloqué ses deux contacts depuis le
-- menu du chat (« Bloquer cette personne » partait en un seul toucher, sans
-- confirmation). block_user() passe le match à is_active = false, et
-- get_my_matches() ne renvoie que les matchs actifs : les 85 messages du
-- compte n'apparaissaient plus nulle part. Débloquer ne changeait rien, la
-- migration 065 laissant la conversation fermée.
--
-- Désormais :
--   - block_user() note que c'est le blocage qui a fermé le match
--     (closed_by_block) ;
--   - unblock_user() rouvre ce match, et seulement lui, dès qu'il ne reste
--     plus aucun blocage entre les deux personnes. C'est celui qui a bloqué
--     qui rouvre : on ne rouvre rien en silence pour l'autre.
--   - Un match supprimé (« Supprimer le match », unmatch) reste fermé.

alter table public.matches
  add column if not exists closed_by_block boolean not null default false;

-- Matchs déjà fermés alors qu'un blocage existe entre les deux personnes.
update public.matches m
   set closed_by_block = true
 where m.is_active = false
   and exists (
     select 1 from public.blocks b
      where (b.blocker_id = m.user_a and b.blocked_id = m.user_b)
         or (b.blocker_id = m.user_b and b.blocked_id = m.user_a)
   );

create or replace function public.block_user(p_target uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null or p_target = v_me then raise exception 'cible_invalide'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (v_me, p_target)
  on conflict do nothing;
  update public.matches
     set is_active = false,
         closed_by_block = true
   where user_a = least(v_me, p_target)
     and user_b = greatest(v_me, p_target)
     and is_active = true;
end $$;

create or replace function public.unblock_user(p_target uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  delete from public.blocks where blocker_id = v_me and blocked_id = p_target;

  -- L'autre m'a aussi bloqué : la conversation reste fermée.
  if exists (
    select 1 from public.blocks
     where blocker_id = p_target and blocked_id = v_me
  ) then
    return;
  end if;

  update public.matches
     set is_active = true,
         closed_by_block = false
   where user_a = least(v_me, p_target)
     and user_b = greatest(v_me, p_target)
     and closed_by_block = true;
end $$;

-- Un match supprimé à la main n'est plus « fermé par un blocage ».
create or replace function public.unmatch(p_match_id uuid)
returns void
language sql
security definer
set search_path to ''
as $$
  update public.matches
     set is_active = false,
         closed_by_block = false
   where id = p_match_id
     and (user_a = (select auth.uid()) or user_b = (select auth.uid()));
$$;

revoke execute on function public.block_user(uuid) from public, anon;
revoke execute on function public.unblock_user(uuid) from public, anon;
revoke execute on function public.unmatch(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;
grant execute on function public.unmatch(uuid) to authenticated;
