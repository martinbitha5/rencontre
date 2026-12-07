-- ---------------------------------------------------------------------------
-- 099 : messages de l'équipe Zola, délai d'arrivée et bouton d'action
-- (07/12/2026)
--
-- 1. Délai. Une personne qui vient de s'inscrire ne voit pas la conversation
--    « Équipe Zola » tout de suite : elle s'ouvre `team_inbox_delay_hours`
--    heures après la création du compte (site_settings, 24 par défaut,
--    réglable au backoffice). Avant, aucun message, aucun push.
--
-- 2. Qui voit quoi. Un message à une personne : elle seule. Un message à tout
--    le monde : les personnes déjà inscrites au moment de l'envoi. Coché
--    « aussi les futurs inscrits » (for_newcomers), il attend aussi chaque
--    nouvelle personne : c'est le cas du mot de bienvenue. Pour elle, il
--    porte la date d'ouverture de sa conversation, pas sa date d'écriture.
--
-- 3. Bouton. cta_label + cta_url : « J'en profite » qui mène à un écran de
--    l'app (« /scan », « /(tabs)/likes »...) ou à une page web (https).
--
-- 4. Fin. expires_at : passé cette date, le message disparaît de l'app
--    (une promo finie ne reste pas affichée).
--
-- La règle est appliquée dans la politique RLS elle-même : les versions de
-- l'app déjà installées, qui lisent la table directement, la respectent aussi.
-- ---------------------------------------------------------------------------

alter table public.team_messages
  add column if not exists cta_label     text,
  add column if not exists cta_url       text,
  add column if not exists expires_at    timestamptz,
  add column if not exists for_newcomers boolean not null default false;

alter table public.team_messages drop constraint if exists team_messages_cta_check;
alter table public.team_messages add constraint team_messages_cta_check check (
  (cta_label is null and cta_url is null)
  or (
    char_length(btrim(cta_label)) between 1 and 40
    and char_length(cta_url) <= 500
    and (cta_url like '/%' or cta_url like 'https://%')
  )
);

-- Le mot de bienvenue attend chaque nouvelle personne.
update public.team_messages set for_newcomers = true where id = 1 and user_id is null;

insert into public.site_settings (key, value)
values ('team_inbox_delay_hours', '24')
on conflict (key) do nothing;

grant select (id, user_id, body, created_at, cta_label, cta_url, expires_at)
  on public.team_messages to authenticated;

-- ---------- Règle de visibilité ----------

-- Moment où la conversation « Équipe Zola » s'ouvre pour cette personne.
create or replace function public.team_inbox_opens_at(p_uid uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select u.created_at + make_interval(hours => coalesce((
           select nullif(btrim(s.value), '')::integer
             from public.site_settings s
            where s.key = 'team_inbox_delay_hours'
         ), 24))
    from auth.users u
   where u.id = p_uid;
$$;

revoke all on function public.team_inbox_opens_at(uuid) from public, anon, authenticated;

-- Ce message est-il visible pour cette personne, maintenant ?
create or replace function public.team_message_visible(
  p_uid uuid,
  p_user_id uuid,
  p_created_at timestamptz,
  p_for_newcomers boolean,
  p_expires_at timestamptz
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_uid is not null
     and (p_expires_at is null or p_expires_at > now())
     and coalesce(public.team_inbox_opens_at(p_uid) <= now(), false)
     and (
       p_user_id = p_uid
       or (
         p_user_id is null
         and (
           p_for_newcomers
           or p_created_at >= (select u.created_at from auth.users u where u.id = p_uid)
         )
       )
     );
$$;

revoke all on function public.team_message_visible(uuid, uuid, timestamptz, boolean, timestamptz) from public, anon;
grant execute on function public.team_message_visible(uuid, uuid, timestamptz, boolean, timestamptz) to authenticated;

drop policy if exists team_messages_select_mine on public.team_messages;
create policy team_messages_select_mine on public.team_messages
  for select to authenticated
  using (public.team_message_visible((select auth.uid()), user_id, created_at, for_newcomers, expires_at));

-- ---------- Côté app ----------

-- Les messages visibles, du plus ancien au plus récent. created_at est la
-- date affichée : pour un message « aussi les futurs inscrits » écrit avant
-- l'ouverture de la conversation, c'est l'ouverture.
create or replace function public.get_team_messages()
returns table (
  id bigint,
  body text,
  created_at timestamptz,
  cta_label text,
  cta_url text,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_opens timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_opens := public.team_inbox_opens_at(v_uid);

  return query
    select t.id, t.body, greatest(t.created_at, v_opens), t.cta_label, t.cta_url, t.expires_at
      from public.team_messages t
     where public.team_message_visible(v_uid, t.user_id, t.created_at, t.for_newcomers, t.expires_at)
     order by greatest(t.created_at, v_opens), t.id
     limit 200;
end;
$$;

revoke all on function public.get_team_messages() from public, anon;
grant execute on function public.get_team_messages() to authenticated;

create or replace function public.get_team_inbox()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_opens  timestamptz;
  v_read   timestamptz;
  v_body   text;
  v_at     timestamptz;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_opens := public.team_inbox_opens_at(v_uid);

  select t.body, greatest(t.created_at, v_opens) into v_body, v_at
    from public.team_messages t
   where public.team_message_visible(v_uid, t.user_id, t.created_at, t.for_newcomers, t.expires_at)
   order by greatest(t.created_at, v_opens) desc, t.id desc
   limit 1;
  if v_at is null then
    return null;
  end if;

  select r.last_read_at into v_read from public.team_message_reads r where r.user_id = v_uid;

  select count(*) into v_unread
    from public.team_messages t
   where public.team_message_visible(v_uid, t.user_id, t.created_at, t.for_newcomers, t.expires_at)
     and (v_read is null or greatest(t.created_at, v_opens) > v_read);

  return jsonb_build_object('last_body', v_body, 'last_at', v_at, 'unread', v_unread);
end;
$$;

revoke all on function public.get_team_inbox() from public, anon;
grant execute on function public.get_team_inbox() to authenticated;

-- ---------- Côté backoffice ----------

drop function if exists public.admin_send_team_message(uuid, text, boolean);

create or replace function public.admin_send_team_message(
  p_user_id       uuid,
  p_body          text,
  p_push          boolean default true,
  p_cta_label     text default null,
  p_cta_url       text default null,
  p_expires_at    timestamptz default null,
  p_for_newcomers boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('admin');
  v_body  text := btrim(coalesce(p_body, ''));
  v_label text := nullif(btrim(coalesce(p_cta_label, '')), '');
  v_url   text := nullif(btrim(coalesce(p_cta_url, '')), '');
  v_id    bigint;
  v_preview text;
  v_sent  integer := 0;
  r record;
begin
  if v_body = '' then
    raise exception 'body_required';
  end if;
  if char_length(v_body) > 2000 then
    raise exception 'body_too_long';
  end if;
  if (v_label is null) <> (v_url is null) then
    raise exception 'cta_incomplete';
  end if;
  if v_url is not null and not (v_url like '/%' or v_url like 'https://%') then
    raise exception 'cta_url_invalid';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'expires_in_past';
  end if;
  if p_user_id is not null
     and not exists (select 1 from public.profiles p where p.user_id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  insert into public.team_messages (user_id, body, author_id, cta_label, cta_url, expires_at, for_newcomers)
  values (p_user_id, v_body, v_admin, v_label, v_url, p_expires_at,
          p_user_id is null and coalesce(p_for_newcomers, false))
  returning id into v_id;

  -- Push seulement à qui voit déjà la conversation : un compte encore dans
  -- son délai d'accueil découvrira le message à l'ouverture, sans push.
  if p_push then
    v_preview := case when char_length(v_body) > 140
                      then left(v_body, 137) || '...'
                      else v_body end;
    for r in
      select distinct t.user_id
        from public.push_tokens t
       where (p_user_id is null or t.user_id = p_user_id)
         and coalesce(public.team_inbox_opens_at(t.user_id) <= now(), false)
    loop
      perform public.send_push_event(jsonb_build_object(
        'type', 'notice',
        'user_id', r.user_id,
        'notice_type', 'team_message',
        'title', 'Équipe Zola',
        'body', v_preview,
        'url', '/team'
      ));
      v_sent := v_sent + 1;
    end loop;
  end if;

  perform public.log_admin_action(
    v_admin, 'team_message_sent', p_user_id, null, 'team_message', v_id::text,
    jsonb_build_object('broadcast', p_user_id is null, 'pushed', v_sent,
                       'cta', v_url, 'expires_at', p_expires_at)
  );

  return jsonb_build_object('ok', true, 'id', v_id, 'pushed', v_sent);
end;
$$;

revoke all on function public.admin_send_team_message(uuid, text, boolean, text, text, timestamptz, boolean) from public, anon;
grant execute on function public.admin_send_team_message(uuid, text, boolean, text, text, timestamptz, boolean) to authenticated;

create or replace function public.admin_list_team_messages(p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
begin
  return coalesce((
    select jsonb_agg(x order by x.created_at desc)
      from (
        select t.id, t.user_id, t.body, t.created_at,
               t.cta_label, t.cta_url, t.expires_at, t.for_newcomers,
               p.display_name as recipient_name,
               (select u.email from auth.users u where u.id = t.author_id) as author_email
          from public.team_messages t
          left join public.profiles p on p.user_id = t.user_id
         order by t.created_at desc
         limit greatest(1, least(coalesce(p_limit, 100), 500))
      ) x
  ), '[]'::jsonb);
end;
$$;

-- Délai d'ouverture de la conversation pour les nouveaux comptes.
create or replace function public.admin_get_team_inbox_delay()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
begin
  return coalesce((
    select nullif(btrim(s.value), '')::integer
      from public.site_settings s where s.key = 'team_inbox_delay_hours'
  ), 24);
end;
$$;

create or replace function public.admin_set_team_inbox_delay(p_hours integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('admin');
begin
  if p_hours is null or p_hours < 0 or p_hours > 24 * 30 then
    raise exception 'delay_invalid';
  end if;
  insert into public.site_settings (key, value, updated_at)
  values ('team_inbox_delay_hours', p_hours::text, now())
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
  perform public.log_admin_action(
    v_admin, 'team_inbox_delay_set', null, null, 'site_setting', 'team_inbox_delay_hours',
    jsonb_build_object('hours', p_hours)
  );
  return p_hours;
end;
$$;

revoke all on function public.admin_get_team_inbox_delay() from public, anon;
revoke all on function public.admin_set_team_inbox_delay(integer) from public, anon;
grant execute on function public.admin_get_team_inbox_delay() to authenticated;
grant execute on function public.admin_set_team_inbox_delay(integer) to authenticated;
