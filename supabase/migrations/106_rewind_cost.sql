-- 106 : liker un profil recalé (rewind) coûte des pièces.
--
-- Décision du 10/12/2026 : revenir sur un profil qu'on a recalé pour le liker
-- coûte 100 pièces, dans Rencontres comme en soirée. L'app demande une
-- confirmation avant ; le débit, lui, ne se fait qu'ici, dans la même
-- transaction que le like : pas de pièces débitées sans like, pas de like
-- sans débit.
--
-- Mode gratuit (052) : le coût vaut 0 tant que free_mode = 1, comme tous les
-- autres coûts. Le prix payant (100) est rangé dans
-- economy_config_paid_backup : le rollback 052 le restaure avec le reste.

-- 1. Nouveau type de mouvement dans le journal des pièces.
alter table public.coin_transactions drop constraint coin_transactions_kind_check;
alter table public.coin_transactions add constraint coin_transactions_kind_check
  check (kind in ('welcome', 'recharge', 'like_back', 'dm', 'event', 'admin',
    'filter', 'filter_online', 'filter_goals', 'filter_dm', 'reward', 'expire',
    'rewind'));

-- 2. Le coût : 0 en mode gratuit, 100 sinon ; 100 dans la grille de retour.
insert into public.economy_config (key, value)
values (
  'rewind_cost',
  case when coalesce(public.economy_value('free_mode'), 0) = 1 then 0 else 100 end
)
on conflict (key) do nothing;

insert into public.economy_config_paid_backup (key, value)
values ('rewind_cost', 100)
on conflict (key) do update set value = excluded.value;

-- 3. Rencontres : liker depuis l'historique des profils recalés.
create or replace function public.like_from_history(p_target uuid)
returns jsonb
language plpgsql security definer set search_path to ''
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

  if not public.like_is_response(v_me, p_target) then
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

-- 4. Soirée : se raviser sur un profil recalé pendant la soirée. Le débit
-- n'a lieu que si event_swipe a bien posé le like ; s'il échoue faute de
-- solde (course entre deux appareils), l'exception annule aussi le like.
create or replace function public.event_like_from_history(p_event uuid, p_target uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_cost int := coalesce(public.economy_value('rewind_cost'), 0);
  v_balance int;
  v_result jsonb;
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  if not exists (
    select 1 from public.event_swipes es
    where es.event_id = p_event and es.swiper_id = v_me
      and es.target_id = p_target and not es.liked
  ) then
    raise exception 'introuvable';
  end if;

  if v_cost > 0 then
    perform public.ensure_wallet(v_me);
    select balance into v_balance from public.coin_wallets where user_id = v_me;
    if coalesce(v_balance, 0) < v_cost then
      return jsonb_build_object(
        'status', 'insufficient_coins', 'cost', v_cost, 'balance', coalesce(v_balance, 0));
    end if;
  end if;

  v_result := public.event_swipe(p_event, p_target, true);

  if v_cost > 0 and v_result->>'status' in ('ok', 'match') then
    if not public.debit_coins(v_me, v_cost, 'rewind', p_target) then
      raise exception 'insufficient_coins';
    end if;
  end if;

  return v_result;
end $$;

-- 5. Le portefeuille expose le coût, pour que l'app l'annonce avant.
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
    'rewind_cost', coalesce(public.economy_value('rewind_cost'), 0),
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
