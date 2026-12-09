-- 104 : en soirée, un homme ne voit que des femmes, une femme que des hommes
-- (09/12/2026).
--
-- Avant : le fil d'une soirée (get_event_feed) montrait TOUTES les personnes
-- présentes, sans regarder le genre. Un homme voyait donc aussi les autres
-- hommes de la salle. Le fil Rencontres, lui, filtrait déjà par genre.
--
-- Maintenant, décision produit du 09/12/2026 : en soirée on ne voit que le
-- genre opposé au sien. Le filtre est posé aux trois endroits :
--   - get_event_feed   : le fil de la soirée ;
--   - get_event_passed : les profils recalés pendant la soirée (une personne
--                        du même genre passée avant ce correctif disparaît) ;
--   - event_swipe      : refuse un like ou un recalage vers une personne du
--                        même genre (event_like_from_history passe par lui).
-- Corps repris tels qu'en production le 09/12/2026 ; seul le filtre s'ajoute.

-- Vrai si les deux comptes ont un genre renseigné et différent.
create or replace function public.event_genders_match(p_me uuid, p_target uuid)
returns boolean
language sql stable security definer set search_path to ''
as $$
  select coalesce((
    select a.gender is not null and b.gender is not null and a.gender <> b.gender
    from public.profiles a, public.profiles b
    where a.user_id = p_me and b.user_id = p_target
  ), false);
$$;
revoke all on function public.event_genders_match(uuid, uuid) from public, anon, authenticated;

create or replace function public.get_event_feed(p_event uuid, p_limit integer default 20)
returns table(user_id uuid, display_name text, birth_date date, gender public.gender, city_name text, bio text, photos jsonb, last_active_at timestamptz, height_cm smallint, job_title text, education text, relationship_goal text, has_children text, wants_children text, smoking text, drinking text, religion text, commune text, languages text[], interests text[], is_verified boolean)
language plpgsql stable security definer set search_path to ''
as $function$
declare
  v_me uuid := (select auth.uid());
  v_gender public.gender;
begin
  if not exists (
    select 1 from public.event_attendees a
    where a.event_id = p_event and a.user_id = v_me
  ) or not public.event_is_open(p_event) then
    raise exception 'non_participant';
  end if;

  select pr.gender into v_gender from public.profiles pr where pr.user_id = v_me;

  return query
  select p.user_id, p.display_name, p.birth_date, p.gender, c.name, p.bio,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', ph.id, 'path', ph.storage_path) order by ph.position)
      from public.photos ph where ph.user_id = p.user_id
    ), '[]'::jsonb),
    case when p.incognito or not p.show_online then null else p.last_active_at end,
    p.height_cm, p.job_title, p.education, p.relationship_goal,
    p.has_children, p.wants_children, p.smoking, p.drinking,
    p.religion, p.commune, p.languages, p.interests, p.is_verified
  from public.event_attendees a
  join public.profiles p on p.user_id = a.user_id
  left join public.cities c on c.id = p.city_id
  where a.event_id = p_event
    and a.user_id <> v_me
    and p.is_onboarded and not p.is_banned
    and not p.incognito
    and v_gender is not null and p.gender is not null and p.gender <> v_gender
    and not exists (
      select 1 from public.event_swipes es
      where es.event_id = p_event and es.swiper_id = v_me and es.target_id = p.user_id
    )
    and not exists (
      select 1 from public.swipes s
      where s.swiper_id = v_me and s.target_id = p.user_id and s.liked
    )
    and not exists (
      select 1 from public.swipes sl
      where sl.swiper_id = p.user_id and sl.target_id = v_me and sl.liked
    )
    and not exists (
      select 1 from public.favorites f
      where f.user_id = v_me and f.target_id = p.user_id
    )
    and not exists (
      select 1 from public.matches m
      where m.user_a = least(v_me, p.user_id) and m.user_b = greatest(v_me, p.user_id)
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = v_me and b.blocked_id = p.user_id)
         or (b.blocker_id = p.user_id and b.blocked_id = v_me)
    )
  order by a.created_at desc
  limit least(greatest(p_limit, 1), 50);
end $function$;

create or replace function public.get_event_passed(p_event uuid)
returns table(user_id uuid, display_name text, birth_date date, gender public.gender, city_name text, bio text, photos jsonb, last_active_at timestamptz, height_cm smallint, job_title text, education text, relationship_goal text, has_children text, wants_children text, smoking text, drinking text, religion text, commune text, languages text[], interests text[], swiped_at timestamptz, is_verified boolean)
language plpgsql stable security definer set search_path to ''
as $function$
declare
  v_me uuid := (select auth.uid());
  v_gender public.gender;
begin
  if not exists (
    select 1 from public.event_attendees a where a.event_id = p_event and a.user_id = v_me
  ) then
    raise exception 'non_participant';
  end if;

  select pr.gender into v_gender from public.profiles pr where pr.user_id = v_me;

  return query
  select p.user_id, p.display_name, p.birth_date, p.gender, c.name, p.bio,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', ph.id, 'path', ph.storage_path) order by ph.position)
      from public.photos ph where ph.user_id = p.user_id
    ), '[]'::jsonb),
    case when p.incognito or not p.show_online then null else p.last_active_at end,
    p.height_cm, p.job_title, p.education, p.relationship_goal,
    p.has_children, p.wants_children, p.smoking, p.drinking,
    p.religion, p.commune, p.languages, p.interests,
    es.created_at, p.is_verified
  from public.event_swipes es
  join public.profiles p on p.user_id = es.target_id
  left join public.cities c on c.id = p.city_id
  where es.event_id = p_event and es.swiper_id = v_me and not es.liked
    and p.is_onboarded and not p.is_banned
    and v_gender is not null and p.gender is not null and p.gender <> v_gender
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = v_me and b.blocked_id = p.user_id)
         or (b.blocker_id = p.user_id and b.blocked_id = v_me)
    )
    and not exists (
      select 1 from public.matches m
      where m.user_a = least(v_me, p.user_id)
        and m.user_b = greatest(v_me, p.user_id)
    )
  order by es.created_at desc
  limit 200;
end $function$;

create or replace function public.event_swipe(p_event uuid, p_target uuid, p_liked boolean)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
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
  -- En soirée, on ne rencontre que l'autre genre (104).
  if not public.event_genders_match(v_me, p_target) then
    raise exception 'profil_introuvable';
  end if;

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

  if p_liked and not public.like_is_response(v_me, p_target) then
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
end $$;
