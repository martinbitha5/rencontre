-- ---------------------------------------------------------------------------
-- 090 : un profil déjà liké ne se like pas une deuxième fois
--
-- Constat (28/11/2026) : dans Rencontres, un profil liké pouvait revenir dans
-- le paquet (rechargement parti avant l'enregistrement du swipe) et être liké
-- de nouveau. La ligne swipes ne se doublait pas (clé primaire), mais :
--   - le compteur de likes de l'app était décompté deux fois ;
--   - si le like était réciproque, le second appel refaisait
--     « insert into matches ... on conflict do update set is_active = true,
--     status = 'active' », ce qui ROUVRAIT une conversation fermée entre-temps
--     (fin de match). Un like en double ne doit jamais faire ça.
--
-- Désormais swipe() et event_swipe() reconnaissent un like déjà posé et
-- répondent { status: 'already_liked', match_id } sans rien toucher : ni quota,
-- ni match. En soirée, la ligne event_swipes est quand même posée pour que le
-- profil quitte le fil de la soirée.
--
-- Le client filtre aussi, de son côté, les profils déjà swipés pendant la
-- session (Discover.tsx). Les deux défenses sont volontaires.
-- ---------------------------------------------------------------------------

create or replace function public.swipe(p_target uuid, p_liked boolean)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_me uuid := (select auth.uid());
  v_quota jsonb;
  v_match_id uuid;
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  if p_target = v_me then raise exception 'cible_invalide'; end if;
  if not exists (
    select 1 from public.profiles where user_id = p_target and is_onboarded and not is_banned
  ) then
    raise exception 'profil_introuvable';
  end if;

  -- Déjà liké : on ne refait rien.
  if p_liked and exists (
    select 1 from public.swipes s
    where s.swiper_id = v_me and s.target_id = p_target and s.liked
  ) then
    select m.id into v_match_id from public.matches m
    where m.user_a = least(v_me, p_target) and m.user_b = greatest(v_me, p_target)
      and m.is_active;
    return jsonb_build_object('status', 'already_liked', 'match_id', v_match_id);
  end if;

  if p_liked then
    v_quota := public.like_quota(v_me);
    if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
      return jsonb_build_object(
        'status', 'limit_reached', 'limit', (v_quota->>'limit')::int);
    end if;
  end if;

  insert into public.swipes (swiper_id, target_id, liked)
  values (v_me, p_target, p_liked)
  on conflict (swiper_id, target_id) do nothing;

  if not p_liked then
    return jsonb_build_object('status', 'ok');
  end if;

  if exists (select 1 from public.swipes where swiper_id = p_target and target_id = v_me and liked) then
    insert into public.matches (user_a, user_b)
    values (least(v_me, p_target), greatest(v_me, p_target))
    on conflict (user_a, user_b) do update set is_active = true, status = 'active'
    returning id into v_match_id;
    return jsonb_build_object('status', 'match', 'match_id', v_match_id);
  end if;

  return jsonb_build_object('status', 'ok');
end $function$;

create or replace function public.event_swipe(p_event uuid, p_target uuid, p_liked boolean)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_me uuid := (select auth.uid());
  v_quota jsonb;
  v_match_id uuid;
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  if p_target = v_me then raise exception 'cible_invalide'; end if;
  if not exists (
    select 1 from public.event_attendees a where a.event_id = p_event and a.user_id = v_me
  ) then
    raise exception 'non_participant';
  end if;
  if not public.event_is_open(p_event) then
    raise exception 'evenement_termine';
  end if;
  if not exists (
    select 1 from public.event_attendees a
    join public.profiles p on p.user_id = a.user_id
    where a.event_id = p_event and a.user_id = p_target
      and p.is_onboarded and not p.is_banned
  ) then
    raise exception 'profil_introuvable';
  end if;

  -- Déjà liké (ce soir ou dans Rencontres) : le profil quitte le fil de la
  -- soirée, sans quota ni match rejoué.
  if p_liked and exists (
    select 1 from public.swipes s
    where s.swiper_id = v_me and s.target_id = p_target and s.liked
  ) then
    insert into public.event_swipes (event_id, swiper_id, target_id, liked)
    values (p_event, v_me, p_target, true)
    on conflict (event_id, swiper_id, target_id) do nothing;
    select m.id into v_match_id from public.matches m
    where m.user_a = least(v_me, p_target) and m.user_b = greatest(v_me, p_target)
      and m.is_active;
    return jsonb_build_object('status', 'already_liked', 'match_id', v_match_id);
  end if;

  if p_liked then
    v_quota := public.like_quota(v_me);
    if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
      return jsonb_build_object(
        'status', 'limit_reached', 'limit', (v_quota->>'limit')::int);
    end if;
  end if;

  insert into public.event_swipes (event_id, swiper_id, target_id, liked)
  values (p_event, v_me, p_target, p_liked)
  on conflict (event_id, swiper_id, target_id)
    do update set liked = excluded.liked, created_at = now();

  if not p_liked then
    return jsonb_build_object('status', 'ok');
  end if;

  insert into public.swipes (swiper_id, target_id, liked)
  values (v_me, p_target, true)
  on conflict (swiper_id, target_id)
    do update set liked = true, created_at = now(), hidden_from_history = false;

  if exists (
    select 1 from public.swipes where swiper_id = p_target and target_id = v_me and liked
  ) then
    insert into public.matches (user_a, user_b)
    values (least(v_me, p_target), greatest(v_me, p_target))
    on conflict (user_a, user_b) do update set is_active = true, status = 'active'
    returning id into v_match_id;
    return jsonb_build_object('status', 'match', 'match_id', v_match_id);
  end if;

  return jsonb_build_object('status', 'ok');
end $function$;
