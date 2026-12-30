-- ---------------------------------------------------------------------------
-- 120 : pause du compte, suppression différée de 30 jours, page « Départs »
--       du backoffice (30/12/2026)
--
-- Un compte a désormais un état (profiles.account_status) :
--   active    normal ;
--   paused    « Suspendre le compte » : masqué partout, sans limite de durée ;
--   deleting  suppression demandée : masqué partout, effacé pour de bon à
--             purge_at (30 jours). Se reconnecter, ou se réinscrire avec le
--             même e-mail, retombe sur ce compte : la personne peut le
--             récupérer tel quel jusqu'à cette date.
--
-- RÈGLE : « visible des autres » s'écrit maintenant
--   is_onboarded and not is_banned and account_status = 'active'
-- Toute nouvelle version d'une fonction listée au §4 doit garder ce test.
--
-- delete_my_account() reste une suppression IMMÉDIATE : les versions de l'app
-- déjà installées l'appellent après avoir promis une suppression définitive.
-- ---------------------------------------------------------------------------

-- 1. État du compte ----------------------------------------------------------

alter table public.profiles
  add column if not exists account_status text not null default 'active'
    constraint profiles_account_status_check check (account_status in ('active', 'paused', 'deleting')),
  add column if not exists status_since timestamptz,
  add column if not exists purge_at timestamptz;

-- Lisibles par le client (son propre profil), jamais modifiables par lui.
grant select (account_status, status_since, purge_at) on public.profiles to authenticated;
revoke update (account_status, status_since, purge_at) on public.profiles from authenticated, anon;

create index if not exists profiles_purge_idx on public.profiles (purge_at)
  where account_status = 'deleting';

-- Délai pendant lequel un compte supprimé peut être récupéré. Un seul endroit.
create or replace function public.account_grace_days()
returns integer language sql immutable set search_path = '' as $$ select 30 $$;
revoke execute on function public.account_grace_days() from public, anon, authenticated;

-- 2. Journal des départs -----------------------------------------------------
-- Ni nom ni e-mail ici : ils sont lus dans le profil tant qu'il existe. Après
-- l'effacement il ne reste que des données non nominatives.

create table if not exists public.account_departures (
  id           bigint generated always as identity primary key,
  user_id      uuid,          -- vidé à l'effacement ; pas de clé étrangère, la ligne survit
  public_id    text,
  kind         text not null check (kind in ('paused', 'deleted')),
  gender       text,
  city_id      integer,
  signed_up_at timestamptz,
  created_at   timestamptz not null default now(),
  purge_at     timestamptz,
  outcome      text not null default 'open' check (outcome in ('open', 'restored', 'superseded', 'purged')),
  closed_at    timestamptz
);
create unique index if not exists account_departures_open_idx
  on public.account_departures (user_id) where outcome = 'open';
create index if not exists account_departures_user_idx on public.account_departures (user_id);
create index if not exists account_departures_list_idx on public.account_departures (outcome, kind, created_at desc);

alter table public.account_departures enable row level security;
revoke all on public.account_departures from public, anon, authenticated;

create or replace function public.open_departure(p_user uuid, p_kind text, p_purge_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Une pause suivie d'une suppression : la suppression remplace la pause.
  update public.account_departures set outcome = 'superseded', closed_at = now()
  where user_id = p_user and outcome = 'open';

  insert into public.account_departures (user_id, public_id, kind, gender, city_id, signed_up_at, purge_at)
  select p.user_id, p.public_id, p_kind, p.gender::text, p.city_id, p.created_at, p_purge_at
  from public.profiles p where p.user_id = p_user;
end $$;
revoke execute on function public.open_departure(uuid, text, timestamptz) from public, anon, authenticated;

-- Quel que soit le chemin de l'effacement (purge, app, backoffice), le journal
-- se ferme et oublie la personne.
create or replace function public.profiles_close_departure()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.account_departures
  set outcome   = case when outcome = 'open' then 'purged' else outcome end,
      closed_at = case when outcome = 'open' then now() else closed_at end,
      user_id   = null
  where user_id = old.user_id;
  return old;
end $$;
revoke execute on function public.profiles_close_departure() from public, anon, authenticated;

drop trigger if exists profiles_close_departure on public.profiles;
create trigger profiles_close_departure before delete on public.profiles
  for each row execute function public.profiles_close_departure();

-- 3. Actions du membre -------------------------------------------------------

create or replace function public.pause_my_account()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me     uuid := (select auth.uid());
  v_status text;
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  select account_status into v_status from public.profiles where user_id = v_me for update;
  if v_status is null then raise exception 'user_not_found'; end if;
  if v_status = 'deleting' then raise exception 'account_deleting'; end if;

  if v_status = 'active' then
    update public.profiles set account_status = 'paused', status_since = now(), purge_at = null
    where user_id = v_me;
    perform public.open_departure(v_me, 'paused', null);
    -- Plus de notifications : l'app réenregistre le téléphone au retour.
    delete from public.push_tokens where user_id = v_me;
  end if;
  return jsonb_build_object('status', 'paused');
end $$;

create or replace function public.request_account_deletion()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me     uuid := (select auth.uid());
  v_status text;
  v_purge  timestamptz;
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  select account_status, purge_at into v_status, v_purge
  from public.profiles where user_id = v_me for update;
  if v_status is null then raise exception 'user_not_found'; end if;

  -- Une seconde demande ne repousse pas l'échéance.
  if v_status <> 'deleting' then
    v_purge := now() + make_interval(days => public.account_grace_days());
    update public.profiles set account_status = 'deleting', status_since = now(), purge_at = v_purge
    where user_id = v_me;
    perform public.open_departure(v_me, 'deleted', v_purge);
    delete from public.push_tokens where user_id = v_me;
  end if;
  return jsonb_build_object('status', 'deleting', 'purge_at', v_purge);
end $$;

create or replace function public.reactivate_account(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set account_status = 'active', status_since = now(), purge_at = null
  where user_id = p_user and account_status <> 'active';
  if not found then return false; end if;
  update public.account_departures set outcome = 'restored', closed_at = now()
  where user_id = p_user and outcome = 'open';
  return true;
end $$;
revoke execute on function public.reactivate_account(uuid) from public, anon, authenticated;

create or replace function public.restore_my_account()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  perform public.reactivate_account(v_me);
  return jsonb_build_object('status', 'active');
end $$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'non_authentifie'; end if;
  if not exists (select 1 from public.account_departures
                 where user_id = v_me and outcome = 'open' and kind = 'deleted') then
    perform public.open_departure(v_me, 'deleted', now());
  end if;
  delete from auth.users where id = v_me;
end $$;

revoke execute on function public.pause_my_account() from public, anon;
revoke execute on function public.request_account_deletion() from public, anon;
revoke execute on function public.restore_my_account() from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.pause_my_account() to authenticated;
grant execute on function public.request_account_deletion() to authenticated;
grant execute on function public.restore_my_account() to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- 4. Masquer partout ce qui n'est pas actif ----------------------------------
-- Les fonctions sont modifiées à partir de leur définition EN BASE : un seul
-- test ajouté, tout le reste (dernières versions, droits) inchangé. Si l'une
-- d'elles a changé de forme, la migration s'arrête au lieu de laisser fuir.

do $patch$
declare
  v_name text;
  v_oid  oid;
  v_old  text;
  v_new  text;
begin
  foreach v_name in array array[
    'add_favorite', 'event_swipe', 'get_discovery_feed', 'get_event_feed', 'get_event_passed',
    'get_favorites', 'get_likers', 'get_my_badges', 'get_my_matches', 'get_passed_profiles',
    'get_profile_views', 'like_back', 'like_from_history', 'nudge_unseen_likes', 'public_counter',
    'record_profile_view', 'send_direct_message', 'send_engagement_nudges', 'swipe', 'start_call'
  ] loop
    select p.oid into strict v_oid from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = v_name;
    v_old := pg_get_functiondef(v_oid);
    continue when v_old like '%account_status%';
    if v_name = 'start_call' then
      v_new := replace(v_old, 'and p.is_banned', 'and (p.is_banned or p.account_status <> ''active'')');
    else
      v_new := regexp_replace(v_old, 'not (p\.)?is_banned', 'not \1is_banned and \1account_status = ''active''', 'g');
    end if;
    if v_new = v_old then raise exception '120 : test de visibilité introuvable dans %', v_name; end if;
    execute v_new;
  end loop;

  -- Backoffice : l'état du compte dans la liste des membres et la fiche.
  v_old := pg_get_functiondef((select p.oid from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_list_users'));
  if v_old not like '%account_status%' then
    v_new := replace(v_old, 'p.is_banned, p.shadowbanned,', 'p.account_status, p.purge_at, p.is_banned, p.shadowbanned,');
    if v_new = v_old then raise exception '120 : admin_list_users a changé'; end if;
    v_old := v_new;
    v_new := replace(v_old, '''is_banned'', pg.is_banned,',
      '''account_status'', pg.account_status, ''purge_at'', pg.purge_at, ''is_banned'', pg.is_banned,');
    if v_new = v_old then raise exception '120 : admin_list_users a changé'; end if;
    execute v_new;
  end if;

  v_old := pg_get_functiondef('public.admin_user_detail(uuid)'::regprocedure);
  if v_old not like '%account_status%' then
    v_new := replace(v_old, '''is_banned'', p.is_banned,',
      '''account_status'', p.account_status, ''status_since'', p.status_since, ''purge_at'', p.purge_at, ''is_banned'', p.is_banned,');
    if v_new = v_old then raise exception '120 : admin_user_detail a changé'; end if;
    execute v_new;
  end if;
end $patch$;

alter policy profiles_select on public.profiles using (
  user_id = (select auth.uid())
  or (
    is_onboarded and not is_banned and account_status = 'active'
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = profiles.user_id)
         or (b.blocker_id = profiles.user_id and b.blocked_id = (select auth.uid()))
    )
  )
);

-- 5. Effacement à l'échéance -------------------------------------------------

create or replace function public.purge_deleted_accounts()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_n    integer := 0;
begin
  for v_user in
    select user_id from public.profiles
    where account_status = 'deleting' and purge_at <= now()
    order by purge_at
    for update skip locked
  loop
    -- Un compte qui résiste ne doit pas bloquer les suivants.
    begin
      delete from auth.users where id = v_user;
      v_n := v_n + 1;
    exception when others then
      raise warning 'purge_deleted_accounts : % (%)', v_user, sqlerrm;
    end;
  end loop;
  return v_n;
end $$;
revoke execute on function public.purge_deleted_accounts() from public, anon, authenticated;

-- 3 h 15 UTC, chaque nuit. Rejouer cron.schedule avec le même nom remplace.
select cron.schedule('zola-purge-deleted-accounts', '15 3 * * *', 'select public.purge_deleted_accounts()');

-- 6. Backoffice --------------------------------------------------------------

create or replace function public.admin_list_departures(
  p_view text default 'deleting', p_limit integer default 100, p_offset integer default 0
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin uuid := public.require_admin();
  v_lim   integer := least(greatest(coalesce(p_limit, 100), 1), 200);
  v_off   integer := greatest(coalesce(p_offset, 0), 0);
  v_out   jsonb;
begin
  if p_view not in ('deleting', 'paused', 'purged', 'restored') then
    raise exception 'invalid_status';
  end if;

  with d as (
    select a.*, case when a.outcome = 'open' and a.kind = 'deleted' then 'deleting'
                     when a.outcome = 'open' then 'paused'
                     else a.outcome end as view
    from public.account_departures a
    where a.outcome <> 'superseded'
  ),
  page as (
    select d.*, coalesce(d.closed_at, d.created_at) as sort_at
    from d where d.view = p_view
    order by coalesce(d.closed_at, d.created_at) desc, d.id desc
    limit v_lim offset v_off
  )
  select jsonb_build_object(
    'grace_days', public.account_grace_days(),
    'counts', jsonb_build_object(
      'deleting', (select count(*) from d where view = 'deleting'),
      'paused',   (select count(*) from d where view = 'paused'),
      'purged',   (select count(*) from d where view = 'purged'),
      'restored', (select count(*) from d where view = 'restored')),
    'deletions_30d', (select count(*) from d where kind = 'deleted' and created_at > now() - interval '30 days'),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', g.id,
        'user_id', p.user_id,
        'public_id', g.public_id,
        'display_name', p.display_name,
        'email', (select u.email from auth.users u where u.id = p.user_id),
        'photo', (select ph.storage_path from public.photos ph
                  where ph.user_id = p.user_id order by ph.position limit 1),
        'kind', g.kind,
        'gender', g.gender,
        'city', (select c.name from public.cities c where c.id = g.city_id),
        'signed_up_at', g.signed_up_at,
        'created_at', g.created_at,
        'purge_at', g.purge_at,
        'closed_at', g.closed_at
      ) order by g.sort_at desc, g.id desc), '[]'::jsonb)
      from page g left join public.profiles p on p.user_id = g.user_id)
  ) into v_out;
  return v_out;
end $$;

-- Pour quelqu'un qui écrit au support au lieu de repasser par l'app.
create or replace function public.admin_restore_account(p_user_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := public.require_admin('admin');
begin
  if p_reason is null or btrim(p_reason) = '' then raise exception 'reason_required'; end if;
  if not exists (select 1 from public.profiles where user_id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  if not public.reactivate_account(p_user_id) then raise exception 'account_already_active'; end if;
  perform public.log_admin_action(v_admin, 'account_restored', p_user_id, p_reason, 'user', p_user_id::text);
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.admin_list_departures(text, integer, integer) from public, anon;
revoke execute on function public.admin_restore_account(uuid, text) from public, anon;
grant execute on function public.admin_list_departures(text, integer, integer) to authenticated;
grant execute on function public.admin_restore_account(uuid, text) to authenticated;
