-- 113 : relances de Zola (17/12/2026).
--
-- Une notification « Zola » de temps en temps, comme le font les grandes
-- applis de rencontre, pour faire revenir les membres qui n'ont pas ouvert
-- l'app depuis un moment. Toucher la notification ouvre Rencontres (ou
-- l'onglet Likes quand la relance parle d'un like reçu).
--
-- Règles :
--   * une passe par jour, à 18h30 heure de Kinshasa (17h30 UTC), par pg_cron ;
--   * seulement les membres inscrits, non bannis, avec un téléphone enregistré
--     pour les notifications, et inactifs depuis au moins `inactive_hours` ;
--   * au plus `max_per_week` relances par semaine glissante (2 par défaut),
--     jamais deux jours de suite (au moins 47 h entre deux) ;
--   * le texte tourne entre plusieurs variantes, jamais deux fois la même à
--     la suite. La variante « like reçu » n'est choisie que si c'est vrai :
--     un like reçu non vu, mêmes règles que le badge de l'onglet Likes (080).
--   * interrupteur au backoffice (Paramètres > Relances), coupé = plus rien.
--
-- Les relances ne s'inscrivent pas dans le centre de notifications de l'app
-- (068) : ce ne sont pas des informations sur le compte.
--
-- L'envoi passe par la fonction Edge send-push (type « nudge »), par lots,
-- avec l'adresse et le secret lus dans Vault comme les autres push.

create extension if not exists pg_cron with schema pg_catalog;

-- Réglages -----------------------------------------------------------------
create table if not exists public.engagement_settings (
  id              integer primary key default 1 check (id = 1),
  nudges_enabled  boolean not null default true,
  max_per_week    integer not null default 2 check (max_per_week between 0 and 7),
  inactive_hours  integer not null default 24 check (inactive_hours between 1 and 720),
  updated_at      timestamptz not null default now(),
  updated_by      uuid
);
insert into public.engagement_settings (id) values (1) on conflict (id) do nothing;

alter table public.engagement_settings enable row level security;
revoke all on public.engagement_settings from anon, authenticated;

-- Journal des relances envoyées -------------------------------------------
create table if not exists public.engagement_nudges (
  id       bigserial primary key,
  user_id  uuid not null references auth.users(id) on delete cascade,
  variant  text not null,
  title    text not null,
  body     text not null,
  url      text not null,
  is_test  boolean not null default false,
  sent_at  timestamptz not null default now()
);
create index if not exists engagement_nudges_user_sent
  on public.engagement_nudges (user_id, sent_at desc);
create index if not exists engagement_nudges_sent
  on public.engagement_nudges (sent_at desc);

alter table public.engagement_nudges enable row level security;
revoke all on public.engagement_nudges from anon, authenticated;
revoke all on sequence public.engagement_nudges_id_seq from anon, authenticated;

-- Likes reçus non vus : mêmes règles que le badge Likes (080) ---------------
create or replace function public.nudge_unseen_likes(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.swipes s
    join public.profiles p on p.user_id = s.swiper_id
    left join public.activity_seen a on a.user_id = p_user
   where s.target_id = p_user and s.liked
     and s.created_at > now() - interval '7 days'
     and s.created_at > coalesce(a.likes_seen_at, '-infinity'::timestamptz)
     and p.is_onboarded and not p.is_banned and not p.shadowbanned
     and not exists (
       select 1 from public.swipes s2
        where s2.swiper_id = p_user and s2.target_id = p.user_id and s2.liked
     )
     and not exists (
       select 1 from public.matches m
        where m.user_a = least(p_user, p.user_id) and m.user_b = greatest(p_user, p.user_id)
     )
     and not exists (
       select 1 from public.blocks b
        where (b.blocker_id = p_user and b.blocked_id = p.user_id)
           or (b.blocker_id = p.user_id and b.blocked_id = p_user)
     );
$$;
revoke all on function public.nudge_unseen_likes(uuid) from public, anon, authenticated;

-- Choix du texte ------------------------------------------------------------
-- Renvoie {variant, title, body, url}. p_last : variante de la relance
-- précédente, jamais reprise deux fois de suite.
create or replace function public.nudge_pick(p_user uuid, p_last text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pool jsonb := jsonb_build_array(
    jsonb_build_object('variant', 'sky',
      'title', 'Les matchs ne tombent pas du ciel…',
      'body',  'Alors à toi de jouer 🙌',
      'url',   '/(tabs)'),
    jsonb_build_object('variant', 'profiles',
      'title', 'Des profils t’attendent 👀',
      'body',  'Ouvre Rencontres et regarde qui est sur Zola en ce moment.',
      'url',   '/(tabs)'),
    jsonb_build_object('variant', 'one_swipe',
      'title', 'Ton prochain match est peut-être à un swipe',
      'body',  'Donne leur chance à quelques profils ce soir 💫',
      'url',   '/(tabs)'),
    jsonb_build_object('variant', 'evening',
      'title', 'La soirée commence 😉',
      'body',  'Viens voir qui est sur Zola ce soir.',
      'url',   '/(tabs)')
  );
  v_pick jsonb;
begin
  -- Un like reçu non vu : la relance la plus forte, et elle est vraie.
  if coalesce(p_last, '') <> 'likes' and public.nudge_unseen_likes(p_user) > 0 then
    return jsonb_build_object('variant', 'likes',
      'title', 'Quelqu’un t’a liké 💛',
      'body',  'Va voir qui dans l’onglet Likes.',
      'url',   '/(tabs)/likes');
  end if;

  select e into v_pick
    from jsonb_array_elements(v_pool) e
   where e->>'variant' <> coalesce(p_last, '')
   order by random()
   limit 1;
  return v_pick;
end $$;
revoke all on function public.nudge_pick(uuid, text) from public, anon, authenticated;

-- Envoi par lots vers send-push ---------------------------------------------
create or replace function public.nudge_post(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url    text;
  v_secret text;
  v_n      integer := jsonb_array_length(coalesce(p_items, '[]'::jsonb));
  i        integer := 0;
begin
  if v_n = 0 then return; end if;
  select max(decrypted_secret) filter (where name = 'push_function_url'),
         max(decrypted_secret) filter (where name = 'push_secret')
    into v_url, v_secret
    from vault.decrypted_secrets
   where name in ('push_function_url', 'push_secret');
  if v_url is null or v_secret is null then return; end if;

  while i < v_n loop
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      body := jsonb_build_object(
        'type', 'nudge',
        'items', (select jsonb_agg(e)::text
                    from jsonb_array_elements(p_items) with ordinality t(e, n)
                   where n > i and n <= i + 200)
      )
    );
    i := i + 200;
  end loop;
end $$;
revoke all on function public.nudge_post(jsonb) from public, anon, authenticated;

-- La passe quotidienne ------------------------------------------------------
create or replace function public.send_engagement_nudges()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_set   public.engagement_settings;
  v_items jsonb := '[]'::jsonb;
  v_pick  jsonb;
  r       record;
begin
  select * into v_set from public.engagement_settings where id = 1;
  if v_set.id is null or not v_set.nudges_enabled or v_set.max_per_week = 0 then
    return 0;
  end if;

  for r in
    select p.user_id,
           (select n.variant from public.engagement_nudges n
             where n.user_id = p.user_id and not n.is_test
             order by n.sent_at desc limit 1) as last_variant
      from public.profiles p
     where p.is_onboarded
       and not p.is_banned
       and coalesce(p.last_active_at, p.created_at) < now() - make_interval(hours => v_set.inactive_hours)
       and exists (select 1 from public.push_tokens t where t.user_id = p.user_id)
       and not exists (
         select 1 from public.engagement_nudges n
          where n.user_id = p.user_id and not n.is_test
            and n.sent_at > now() - interval '47 hours'
       )
       and (select count(*) from public.engagement_nudges n
             where n.user_id = p.user_id and not n.is_test
               and n.sent_at > now() - interval '7 days') < v_set.max_per_week
  loop
    v_pick := public.nudge_pick(r.user_id, r.last_variant);
    insert into public.engagement_nudges (user_id, variant, title, body, url)
    values (r.user_id, v_pick->>'variant', v_pick->>'title', v_pick->>'body', v_pick->>'url');
    v_items := v_items || jsonb_build_array(
      v_pick || jsonb_build_object('user_id', r.user_id)
    );
  end loop;

  begin
    perform public.nudge_post(v_items);
  exception when others then
    null; -- best-effort : le journal reste, comme pour les autres push
  end;
  return jsonb_array_length(v_items);
end $$;
revoke all on function public.send_engagement_nudges() from public, anon, authenticated;

-- Planification : tous les jours à 17h30 UTC (18h30 à Kinshasa).
select cron.schedule(
  'zola-engagement-nudges',
  '30 17 * * *',
  $$select public.send_engagement_nudges()$$
);

-- Backoffice ----------------------------------------------------------------
create or replace function public.admin_engagement()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('moderator');
  v_set   public.engagement_settings;
begin
  select * into v_set from public.engagement_settings where id = 1;
  return jsonb_build_object(
    'settings', jsonb_build_object(
      'nudges_enabled', v_set.nudges_enabled,
      'max_per_week',   v_set.max_per_week,
      'inactive_hours', v_set.inactive_hours,
      'updated_at',     v_set.updated_at
    ),
    'schedule', 'Tous les jours à 18h30 (heure de Kinshasa)',
    'sent_today', (select count(*) from public.engagement_nudges
                    where not is_test and sent_at > date_trunc('day', now())),
    'sent_7d', (select count(*) from public.engagement_nudges
                 where not is_test and sent_at > now() - interval '7 days'),
    'people_7d', (select count(distinct user_id) from public.engagement_nudges
                   where not is_test and sent_at > now() - interval '7 days'),
    -- Revenus : la personne a rouvert l'app après sa dernière relance.
    'came_back_7d', (
      select count(*) from (
        select distinct on (n.user_id) n.user_id, n.sent_at
          from public.engagement_nudges n
         where not n.is_test and n.sent_at > now() - interval '7 days'
         order by n.user_id, n.sent_at desc
      ) last
      join public.profiles p on p.user_id = last.user_id
     where p.last_active_at > last.sent_at
    ),
    'by_variant', coalesce((
      select jsonb_agg(jsonb_build_object('variant', variant, 'title', title, 'count', c) order by c desc)
        from (select variant, max(title) title, count(*) c
                from public.engagement_nudges
               where not is_test and sent_at > now() - interval '30 days'
               group by variant) v
    ), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d, 'count', c) order by d desc)
        from (select date_trunc('day', sent_at)::date d, count(*) c
                from public.engagement_nudges
               where not is_test and sent_at > now() - interval '14 days'
               group by 1) x
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_engagement() from public, anon;
grant execute on function public.admin_engagement() to authenticated;

create or replace function public.admin_set_nudges(p_enabled boolean, p_max_per_week integer default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('admin');
begin
  if p_max_per_week is not null and (p_max_per_week < 0 or p_max_per_week > 7) then
    raise exception 'bad_value';
  end if;
  update public.engagement_settings
     set nudges_enabled = coalesce(p_enabled, nudges_enabled),
         max_per_week   = coalesce(p_max_per_week, max_per_week),
         updated_at = now(), updated_by = v_admin
   where id = 1;
  perform public.log_admin_action(
    v_admin,
    case when p_enabled is false then 'nudges_disabled'
         when p_enabled is true then 'nudges_enabled'
         else 'nudges_updated' end,
    null, null, 'settings', 'nudges',
    jsonb_build_object('max_per_week', p_max_per_week)
  );
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_set_nudges(boolean, integer) from public, anon;
grant execute on function public.admin_set_nudges(boolean, integer) to authenticated;

-- Relance d'essai sur son propre téléphone, sans toucher aux compteurs.
create or replace function public.admin_send_test_nudge()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('moderator');
  v_pick  jsonb;
  v_tok   integer;
begin
  select count(*) into v_tok from public.push_tokens where user_id = v_admin;
  if v_tok = 0 then
    return jsonb_build_object('ok', false, 'error', 'no_device');
  end if;
  v_pick := public.nudge_pick(v_admin, null);
  insert into public.engagement_nudges (user_id, variant, title, body, url, is_test)
  values (v_admin, v_pick->>'variant', v_pick->>'title', v_pick->>'body', v_pick->>'url', true);
  perform public.nudge_post(jsonb_build_array(v_pick || jsonb_build_object('user_id', v_admin)));
  return jsonb_build_object('ok', true, 'title', v_pick->>'title', 'body', v_pick->>'body');
end $$;
revoke all on function public.admin_send_test_nudge() from public, anon;
grant execute on function public.admin_send_test_nudge() to authenticated;
