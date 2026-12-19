-- 115 : une limite de likes EN RETOUR par jour (19/12/2026).
--
-- Jusqu'ici (102) répondre à un like n'était ni limité ni décompté : un
-- membre très liké pouvait accepter des dizaines de likes par jour et
-- matcher avec tout le monde. Décidé le 19/12/2026 :
--   - compte NON vérifié : 5 likes en retour par jour
--     (economy_config.free_daily_like_backs) ;
--   - compte vérifié     : 10 likes en retour par jour
--     (economy_config.verified_daily_like_backs).
-- Comme pour les likes (102) : la vérification, gratuite, donne plus de
-- liberté ; aucun achat ne lève la limite. Une valeur à 0 (ou négative) veut
-- dire « illimité ». Le compteur repart à minuit heure de Kinshasa.
--
-- « Like en retour » = liker quelqu'un qui nous a DÉJÀ liké, quel que soit
-- l'endroit : Activité (like_back), Rencontres (swipe), historique
-- (like_from_history) ou soirée (event_swipe). Sans les quatre, la limite se
-- contournerait en retrouvant la personne dans le fil. Ces likes restent
-- hors du quota de likes classique (102), qui ne change pas.
--
-- Voir qui nous a liké reste libre : get_likers() n'est pas modifiée (un like
-- reçu y reste visible 7 jours).
--
-- Réponse en cas de refus :
--   - swipe, like_from_history, event_swipe : { status: 'limit_reached',
--     limit, kind: 'like_back' }. L'app déjà installée (sans `kind`) affiche
--     son message habituel de limite de likes : pas parfait, mais sans
--     danger ;
--   - like_back : exception 'like_back_limit'. L'app déjà installée lisait
--     tout statut inconnu comme un match (et ouvrait une conversation
--     inexistante) ; une exception lui fait afficher « Impossible de liker ce
--     profil pour l'instant », ce qui est juste. La nouvelle version lit
--     l'exception et affiche le vrai message.

-- ---------------------------------------------------------------------------
-- 1. Les deux limites
-- ---------------------------------------------------------------------------
insert into public.economy_config (key, value) values ('free_daily_like_backs', 5)
on conflict (key) do update set value = excluded.value;
insert into public.economy_config (key, value) values ('verified_daily_like_backs', 10)
on conflict (key) do update set value = excluded.value;

-- ---------------------------------------------------------------------------
-- 2. like_back_quota() : même forme que like_quota() { unlimited, limit,
--    used, left }, mais ne compte QUE les réponses.
-- ---------------------------------------------------------------------------
create or replace function public.like_back_quota(p_user uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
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
    v_limit := coalesce(public.economy_value('verified_daily_like_backs'), 10);
  else
    v_limit := coalesce(public.economy_value('free_daily_like_backs'), 5);
  end if;

  if v_limit <= 0 then
    return jsonb_build_object(
      'unlimited', true, 'limit', null, 'used', null, 'left', null);
  end if;

  v_day_start := date_trunc('day', now() at time zone 'Africa/Kinshasa')
                 at time zone 'Africa/Kinshasa';

  -- Exactement le complément de like_quota() : un like du jour dont la cible
  -- nous avait liké avant (ou au même instant).
  select count(*) into v_used
  from public.swipes s
  where s.swiper_id = p_user
    and s.liked
    and s.created_at >= v_day_start
    and exists (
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

revoke all on function public.like_back_quota(uuid) from public, anon, authenticated;
grant execute on function public.like_back_quota(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3. swipe() : la réponse passe par la nouvelle limite
-- ---------------------------------------------------------------------------
create or replace function public.swipe(p_target uuid, p_liked boolean)
returns jsonb
language plpgsql
security definer
set search_path to ''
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

  if p_liked then
    if public.like_is_response(v_me, p_target) then
      v_quota := public.like_back_quota(v_me);
      if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
        return jsonb_build_object(
          'status', 'limit_reached', 'limit', (v_quota->>'limit')::int, 'kind', 'like_back');
      end if;
    else
      v_quota := public.like_quota(v_me);
      if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
        return jsonb_build_object(
          'status', 'limit_reached', 'limit', (v_quota->>'limit')::int);
      end if;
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

-- ---------------------------------------------------------------------------
-- 4. like_from_history() : idem
-- ---------------------------------------------------------------------------
create or replace function public.like_from_history(p_target uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_quota jsonb;
  v_match_id uuid;
  v_cost int := coalesce(public.economy_value('rewind_cost'), 0);
  v_balance int;
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  if not exists (
    select 1 from public.swipes s
    where s.swiper_id = v_me and s.target_id = p_target and not s.liked
  ) then raise exception 'introuvable'; end if;
  if not exists (
    select 1 from public.profiles where user_id = p_target and is_onboarded and not is_banned
  ) then raise exception 'profil_introuvable'; end if;

  if public.like_is_response(v_me, p_target) then
    v_quota := public.like_back_quota(v_me);
    if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
      return jsonb_build_object(
        'status', 'limit_reached', 'limit', (v_quota->>'limit')::int, 'kind', 'like_back');
    end if;
  else
    v_quota := public.like_quota(v_me);
    if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
      return jsonb_build_object(
        'status', 'limit_reached', 'limit', (v_quota->>'limit')::int);
    end if;
  end if;

  if v_cost > 0 then
    perform public.ensure_wallet(v_me);
    if not public.debit_coins(v_me, v_cost, 'rewind', p_target) then
      select balance into v_balance from public.coin_wallets where user_id = v_me;
      return jsonb_build_object(
        'status', 'insufficient_coins', 'cost', v_cost, 'balance', coalesce(v_balance, 0));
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

-- ---------------------------------------------------------------------------
-- 5. event_swipe() : idem
-- ---------------------------------------------------------------------------
create or replace function public.event_swipe(p_event uuid, p_target uuid, p_liked boolean)
returns jsonb
language plpgsql
security definer
set search_path to ''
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

  if p_liked then
    if public.like_is_response(v_me, p_target) then
      v_quota := public.like_back_quota(v_me);
      if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
        return jsonb_build_object(
          'status', 'limit_reached', 'limit', (v_quota->>'limit')::int, 'kind', 'like_back');
      end if;
    else
      v_quota := public.like_quota(v_me);
      if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
        return jsonb_build_object(
          'status', 'limit_reached', 'limit', (v_quota->>'limit')::int);
      end if;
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
-- 6. like_back() (Activité) : la limite avant tout débit ou écriture
-- ---------------------------------------------------------------------------
create or replace function public.like_back(p_target uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_cost int := coalesce(public.economy_value('like_back_cost'), 10);
  v_match_id uuid;
  v_balance int;
  v_quota jsonb;
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  if p_target = v_me then raise exception 'cible_invalide'; end if;
  if not exists (
    select 1 from public.profiles where user_id = p_target and is_onboarded and not is_banned
  ) then raise exception 'profil_introuvable'; end if;
  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_me and b.blocked_id = p_target)
       or (b.blocker_id = p_target and b.blocked_id = v_me)
  ) then raise exception 'bloque'; end if;
  if not exists (
    select 1 from public.swipes s
    where s.swiper_id = p_target and s.target_id = v_me and s.liked
  ) then raise exception 'pas_de_like'; end if;

  -- Déjà liké en retour : renvoyer le match existant sans redébiter.
  if exists (
    select 1 from public.swipes s
    where s.swiper_id = v_me and s.target_id = p_target and s.liked
  ) then
    select id into v_match_id from public.matches
    where user_a = least(v_me, p_target) and user_b = greatest(v_me, p_target);
    if v_match_id is not null then
      return jsonb_build_object('status', 'match', 'match_id', v_match_id);
    end if;
  end if;

  -- Limite du jour (voir l'en-tête : exception, pas un statut).
  v_quota := public.like_back_quota(v_me);
  if not (v_quota->>'unlimited')::boolean and (v_quota->>'left')::int <= 0 then
    raise exception 'like_back_limit' using detail = (v_quota->>'limit');
  end if;

  perform public.ensure_wallet(v_me);
  if not public.debit_coins(v_me, v_cost, 'like_back', p_target) then
    select balance into v_balance from public.coin_wallets where user_id = v_me;
    return jsonb_build_object('status', 'insufficient_coins', 'cost', v_cost,
      'balance', coalesce(v_balance, 0));
  end if;

  insert into public.swipes (swiper_id, target_id, liked)
  values (v_me, p_target, true)
  on conflict (swiper_id, target_id) do update set liked = true, created_at = now();

  insert into public.matches (user_a, user_b, status, origin, initiated_by)
  values (least(v_me, p_target), greatest(v_me, p_target), 'active', 'swipe', v_me)
  on conflict (user_a, user_b) do update set is_active = true, status = 'active'
  returning id into v_match_id;

  select balance into v_balance from public.coin_wallets where user_id = v_me;
  return jsonb_build_object('status', 'match', 'match_id', v_match_id, 'balance', v_balance);
end $$;

-- ---------------------------------------------------------------------------
-- 7. get_wallet() : expose aussi la limite des likes en retour
-- ---------------------------------------------------------------------------
create or replace function public.get_wallet()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_balance int;
  v_free_used int;
  v_expiring int;
  v_expiring_at timestamptz;
  v_incognito_until timestamptz;
  v_quota jsonb;
  v_back jsonb;
  v_verified_limit int := coalesce(public.economy_value('verified_daily_likes'), 100);
  v_verified_back int := coalesce(public.economy_value('verified_daily_like_backs'), 10);
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  perform public.ensure_wallet(v_me);
  select balance, free_dms_used, expiring_balance, expiring_at
    into v_balance, v_free_used, v_expiring, v_expiring_at
  from public.coin_wallets where user_id = v_me;
  select incognito_until into v_incognito_until
  from public.entitlements where user_id = v_me;
  v_quota := public.like_quota(v_me);
  v_back := public.like_back_quota(v_me);

  return jsonb_build_object(
    'balance', v_balance,
    'expiring_balance', v_expiring,
    'expiring_at', v_expiring_at,
    'free_dms_used', v_free_used,
    'free_dm_quota', coalesce(public.economy_value('free_dm_quota'), 5),
    'like_back_cost', coalesce(public.economy_value('like_back_cost'), 400),
    'dm_cost', coalesce(public.economy_value('dm_cost'), 200),
    'rewind_cost', coalesce(public.economy_value('rewind_cost'), 0),
    'incognito_cost', coalesce(public.economy_value('incognito_cost'), 0),
    'incognito_until', v_incognito_until,
    'filter_online_cost', coalesce(public.economy_value('filter_online_cost'), 8000),
    'filter_goals_cost', coalesce(public.economy_value('filter_goals_cost'), 8000),
    'filter_dm_cost', coalesce(public.economy_value('filter_dm_cost'), 16000),
    'likes_unlimited', (v_quota->>'unlimited')::boolean,
    'daily_like_limit', (v_quota->>'limit')::int,
    'likes_left', (v_quota->>'left')::int,
    'verified_daily_like_limit', case when v_verified_limit > 0 then v_verified_limit end,
    'like_backs_unlimited', (v_back->>'unlimited')::boolean,
    'daily_like_back_limit', (v_back->>'limit')::int,
    'like_backs_left', (v_back->>'left')::int,
    'verified_daily_like_back_limit', case when v_verified_back > 0 then v_verified_back end
  );
end $$;
