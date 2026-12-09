-- 102 : une limite de likes par jour pour tout le monde (09/12/2026).
--
-- Avant (033) : un compte vérifié likait sans limite, un compte non vérifié
-- avait 30 likes par jour.
-- Maintenant, validé le 09/12/2026 :
--   - compte NON vérifié : 25 likes par jour (economy_config.free_daily_likes) ;
--   - compte vérifié     : 100 likes par jour (economy_config.verified_daily_likes).
-- La vérification reste ce qui donne de la liberté (quatre fois plus de likes),
-- mais un like garde de la valeur : plus personne ne peut liker tout le monde.
--
-- Règles qui vont avec :
--   1. Répondre à un like ne compte pas. Liker quelqu'un qui nous a DÉJÀ liké
--      (like en retour depuis Activité, ou en le croisant dans Rencontres,
--      l'historique ou une soirée) n'est ni bloqué par la limite ni décompté.
--   2. Les likes en soirée comptent dans le même quota (déjà le cas :
--      event_swipe() écrit aussi dans public.swipes).
--   3. Le compteur repart à zéro à minuit heure de Kinshasa et Brazzaville
--      (Africa/Kinshasa, UTC+1), au lieu de minuit UTC (1 h du matin là-bas).
--
-- Réglages : les deux limites vivent dans economy_config et se changent sans
-- migration ni nouvelle version de l'app. Une valeur à 0 (ou négative) veut
-- dire « illimité » pour ce type de compte.
--
-- Rien ne change pour l'app installée : get_wallet() renvoie toujours
-- likes_unlimited / daily_like_limit / likes_left, désormais renseignés aussi
-- pour un compte vérifié ; et le refus reste { status: 'limit_reached', limit }.

-- ---------------------------------------------------------------------------
-- 1. Les deux limites
-- ---------------------------------------------------------------------------
insert into public.economy_config (key, value) values ('free_daily_likes', 25)
on conflict (key) do update set value = excluded.value;

insert into public.economy_config (key, value) values ('verified_daily_likes', 100)
on conflict (key) do update set value = excluded.value;

-- ---------------------------------------------------------------------------
-- 2. « Est-ce une réponse ? » : la cible m'a-t-elle déjà liké ?
-- ---------------------------------------------------------------------------
-- Interne : dire si quelqu'un nous a liké est une information protégée (c'est
-- tout l'intérêt de l'onglet Activité). Aucun rôle client ne peut l'appeler.
create or replace function public.like_is_response(p_me uuid, p_target uuid)
returns boolean
language sql stable security definer set search_path to ''
as $$
  select exists (
    select 1 from public.swipes s
    where s.swiper_id = p_target and s.target_id = p_me and s.liked
  );
$$;

revoke all on function public.like_is_response(uuid, uuid) from public, anon, authenticated;
grant execute on function public.like_is_response(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3. like_quota() : une limite par type de compte, journée de Kinshasa,
--    réponses non décomptées
-- ---------------------------------------------------------------------------
-- Même signature et même forme de retour qu'en 033 : { unlimited, limit, used,
-- left }. Les droits existants (service_role seulement) sont conservés.
create or replace function public.like_quota(p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare
  v_verified boolean;
  v_limit int;
  v_used int;
  v_day_start timestamptz;
begin
  if p_user is null then raise exception 'non_authentifie'; end if;

  select coalesce(p.is_verified, false) into v_verified
  from public.profiles p where p.user_id = p_user;

  if coalesce(v_verified, false) then
    v_limit := coalesce(public.economy_value('verified_daily_likes'), 100);
  else
    v_limit := coalesce(public.economy_value('free_daily_likes'), 25);
  end if;

  if v_limit <= 0 then
    return jsonb_build_object(
      'unlimited', true, 'limit', null, 'used', null, 'left', null);
  end if;

  -- Minuit à Kinshasa et Brazzaville.
  v_day_start := date_trunc('day', now() at time zone 'Africa/Kinshasa')
                 at time zone 'Africa/Kinshasa';

  -- Seuls les likes comptent (passer un profil n'est jamais limité), et pas
  -- ceux qui répondaient à un like déjà reçu.
  select count(*) into v_used
  from public.swipes s
  where s.swiper_id = p_user
    and s.liked
    and s.created_at >= v_day_start
    and not exists (
      select 1 from public.swipes r
      where r.swiper_id = s.target_id and r.target_id = p_user
        and r.liked and r.created_at <= s.created_at
    );

  return jsonb_build_object(
    'unlimited', false,
    'limit', v_limit,
    'used', v_used,
    'left', greatest(v_limit - coalesce(v_used, 0), 0)
  );
end $$;

-- ---------------------------------------------------------------------------
-- 4. Les trois portes du like : une réponse passe même à la limite
-- ---------------------------------------------------------------------------
-- Corps repris tels qu'en production le 09/12/2026 (090 et 056). Seule la
-- vérification du quota change : elle est sautée quand la cible nous a déjà
-- liké. like_back() n'a jamais consulté le quota : rien à y changer.

create or replace function public.swipe(p_target uuid, p_liked boolean)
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
    select 1 from public.profiles where user_id = p_target and is_onboarded and not is_banned
  ) then
    raise exception 'profil_introuvable';
  end if;

  if p_liked and exists (
    select 1 from public.swipes s
    where s.swiper_id = v_me and s.target_id = p_target and s.liked
  ) then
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
end $$;

create or replace function public.like_from_history(p_target uuid)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_quota jsonb;
  v_match_id uuid;
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  if not exists (
    select 1 from public.swipes s
    where s.swiper_id = v_me and s.target_id = p_target and not s.liked
  ) then raise exception 'introuvable'; end if;
  if not exists (
    select 1 from public.profiles where user_id = p_target and is_onboarded and not is_banned
  ) then raise exception 'profil_introuvable'; end if;

  if not public.like_is_response(v_me, p_target) then
    v_quota := public.like_quota(v_me);
    if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
      return jsonb_build_object(
        'status', 'limit_reached', 'limit', (v_quota->>'limit')::int);
    end if;
  end if;

  update public.swipes set liked = true, created_at = now()
  where swiper_id = v_me and target_id = p_target;

  if exists (select 1 from public.swipes where swiper_id = p_target and target_id = v_me and liked) then
    insert into public.matches (user_a, user_b)
    values (least(v_me, p_target), greatest(v_me, p_target))
    on conflict (user_a, user_b) do update set is_active = true, status = 'active'
    returning id into v_match_id;
    return jsonb_build_object('status', 'match', 'match_id', v_match_id);
  end if;

  return jsonb_build_object('status', 'ok');
end $$;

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

-- ---------------------------------------------------------------------------
-- 5. get_wallet() : la limite d'un compte vérifié, pour les messages de l'app
-- ---------------------------------------------------------------------------
-- Un compte non vérifié lit « vérifie ton profil pour en avoir 100 » : le
-- chiffre vient d'ici, pas d'une constante de l'app. Seul ajout au retour :
-- verified_daily_like_limit (null si illimité). Le reste est inchangé.
create or replace function public.get_wallet()
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_balance int;
  v_free_used int;
  v_expiring int;
  v_expiring_at timestamptz;
  v_incognito_until timestamptz;
  v_quota jsonb;
  v_verified_limit int := coalesce(public.economy_value('verified_daily_likes'), 100);
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  perform public.ensure_wallet(v_me);
  select balance, free_dms_used, expiring_balance, expiring_at
    into v_balance, v_free_used, v_expiring, v_expiring_at
  from public.coin_wallets where user_id = v_me;
  select incognito_until into v_incognito_until
  from public.entitlements where user_id = v_me;
  v_quota := public.like_quota(v_me);

  return jsonb_build_object(
    'balance', v_balance,
    'expiring_balance', v_expiring,
    'expiring_at', v_expiring_at,
    'free_dms_used', v_free_used,
    'free_dm_quota', coalesce(public.economy_value('free_dm_quota'), 5),
    'like_back_cost', coalesce(public.economy_value('like_back_cost'), 400),
    'dm_cost', coalesce(public.economy_value('dm_cost'), 200),
    'incognito_cost', coalesce(public.economy_value('incognito_cost'), 0),
    'incognito_until', v_incognito_until,
    'filter_online_cost', coalesce(public.economy_value('filter_online_cost'), 8000),
    'filter_goals_cost', coalesce(public.economy_value('filter_goals_cost'), 8000),
    'filter_dm_cost', coalesce(public.economy_value('filter_dm_cost'), 16000),
    'likes_unlimited', (v_quota->>'unlimited')::boolean,
    'daily_like_limit', (v_quota->>'limit')::int,
    'likes_left', (v_quota->>'left')::int,
    'verified_daily_like_limit', case when v_verified_limit > 0 then v_verified_limit end
  );
end $$;
