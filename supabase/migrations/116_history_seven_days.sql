-- 116 — Historique limité à 7 jours (20/12/2026).
--
-- Un profil passé reste dans l'historique 7 jours : le temps de se raviser
-- (like ou message). Passé ce délai, il quitte la liste, et le like depuis
-- l'historique est refusé côté serveur (« historique_expire »), pour que la
-- règle ne dépende pas du client.
--
-- La durée vit dans economy_config.history_days (0 = sans limite), comme les
-- autres réglages. Rien n'est supprimé : les swipes restent en base, seule
-- la fenêtre de lecture change.

insert into public.economy_config (key, value)
values ('history_days', 7)
on conflict (key) do nothing;

create or replace function public.get_passed_profiles()
returns table(user_id uuid, display_name text, birth_date date, gender public.gender, city_name text, bio text, photos jsonb, last_active_at timestamp with time zone, height_cm smallint, job_title text, education text, relationship_goal text, has_children text, wants_children text, smoking text, drinking text, religion text, commune text, languages text[], interests text[], swiped_at timestamp with time zone, is_verified boolean)
language sql
stable security definer
set search_path to ''
as $function$
  select p.user_id, p.display_name, p.birth_date, p.gender, c.name, p.bio,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', ph.id, 'path', ph.storage_path) order by ph.position)
      from public.photos ph where ph.user_id = p.user_id
    ), '[]'::jsonb),
    case when p.incognito or not p.show_online then null else p.last_active_at end,
    p.height_cm, p.job_title, p.education, p.relationship_goal,
    p.has_children, p.wants_children, p.smoking, p.drinking,
    p.religion, p.commune, p.languages, p.interests,
    s.created_at, p.is_verified
  from public.swipes s
  join public.profiles p on p.user_id = s.target_id
  left join public.cities c on c.id = p.city_id
  where s.swiper_id = (select auth.uid()) and not s.liked
    and not s.hidden_from_history
    and (
      coalesce(public.economy_value('history_days'), 7) <= 0
      or s.created_at > now() - make_interval(days => coalesce(public.economy_value('history_days'), 7)::int)
    )
    and p.is_onboarded and not p.is_banned
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.user_id)
         or (b.blocker_id = p.user_id and b.blocked_id = (select auth.uid()))
    )
    and not exists (
      select 1 from public.matches m
      where m.user_a = least((select auth.uid()), p.user_id)
        and m.user_b = greatest((select auth.uid()), p.user_id)
    )
  order by s.created_at desc
  limit 200;
$function$;

create or replace function public.like_from_history(p_target uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_me uuid := (select auth.uid());
  v_quota jsonb;
  v_match_id uuid;
  v_cost int := coalesce(public.economy_value('rewind_cost'), 0);
  v_days int := coalesce(public.economy_value('history_days'), 7)::int;
  v_passed_at timestamptz;
  v_balance int;
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  select s.created_at into v_passed_at
  from public.swipes s
  where s.swiper_id = v_me and s.target_id = p_target and not s.liked;
  if v_passed_at is null then raise exception 'introuvable'; end if;
  if v_days > 0 and v_passed_at <= now() - make_interval(days => v_days) then
    raise exception 'historique_expire';
  end if;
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
end $function$;
