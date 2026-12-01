-- ---------------------------------------------------------------------------
-- 092 : messages de l'équipe Zola (01/12/2026)
--
-- Une conversation « Équipe Zola » dans Discussions, comme les messageries
-- des grandes apps. L'équipe y écrit depuis le backoffice, soit à une
-- personne précise, soit à tout le monde (user_id null). La personne lit,
-- elle ne répond pas ici : pour écrire à l'équipe, il y a déjà « Signaler un
-- problème » (app_feedback, migration 088).
--
-- La conversation n'est pas épinglée : elle se range parmi les autres selon
-- la date de son dernier message.
--
-- Lecture : une ligne par personne dans team_message_reads, la date du
-- dernier passage. Les messages plus récents comptent comme non lus.
--
-- Envoi : admin_send_team_message(), réservé aux admins. Push optionnel, via
-- send-push (type notice, url /team). Pour un message à tout le monde, un
-- push par personne qui a un téléphone enregistré.
-- ---------------------------------------------------------------------------

create table if not exists public.team_messages (
  id         bigint generated always as identity primary key,
  -- Destinataire. null = tout le monde.
  user_id    uuid references auth.users (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  author_id  uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists team_messages_user_created
  on public.team_messages (user_id, created_at desc);
create index if not exists team_messages_broadcast_created
  on public.team_messages (created_at desc) where user_id is null;

alter table public.team_messages enable row level security;

drop policy if exists team_messages_select_mine on public.team_messages;
create policy team_messages_select_mine on public.team_messages
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));

revoke all on public.team_messages from anon, authenticated;
-- L'auteur (un membre de l'équipe) n'est jamais exposé à l'app.
grant select (id, user_id, body, created_at) on public.team_messages to authenticated;

create table if not exists public.team_message_reads (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  last_read_at timestamptz not null default now()
);

alter table public.team_message_reads enable row level security;

drop policy if exists team_message_reads_select_own on public.team_message_reads;
create policy team_message_reads_select_own on public.team_message_reads
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.team_message_reads from anon, authenticated;
grant select on public.team_message_reads to authenticated;

-- ---------- Côté app ----------

-- Résumé pour la liste des conversations : dernier message, sa date, et le
-- nombre de non lus. null s'il n'y a encore aucun message.
create or replace function public.get_team_inbox()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_last public.team_messages;
  v_read timestamptz;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_last
    from public.team_messages t
   where t.user_id is null or t.user_id = v_uid
   order by t.created_at desc, t.id desc
   limit 1;
  if v_last.id is null then
    return null;
  end if;

  select r.last_read_at into v_read from public.team_message_reads r where r.user_id = v_uid;

  select count(*) into v_unread
    from public.team_messages t
   where (t.user_id is null or t.user_id = v_uid)
     and (v_read is null or t.created_at > v_read);

  return jsonb_build_object(
    'last_body', v_last.body,
    'last_at', v_last.created_at,
    'unread', v_unread
  );
end;
$$;

revoke all on function public.get_team_inbox() from public, anon;
grant execute on function public.get_team_inbox() to authenticated;

create or replace function public.mark_team_messages_read()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.team_message_reads (user_id, last_read_at)
  values (auth.uid(), now())
  on conflict (user_id) do update set last_read_at = excluded.last_read_at;
$$;

revoke all on function public.mark_team_messages_read() from public, anon;
grant execute on function public.mark_team_messages_read() to authenticated;

-- ---------- Côté backoffice ----------

create or replace function public.admin_send_team_message(
  p_user_id uuid,
  p_body    text,
  p_push    boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('admin');
  v_body  text := btrim(coalesce(p_body, ''));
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
  if p_user_id is not null
     and not exists (select 1 from public.profiles p where p.user_id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  insert into public.team_messages (user_id, body, author_id)
  values (p_user_id, v_body, v_admin)
  returning id into v_id;

  if p_push then
    v_preview := case when char_length(v_body) > 140
                      then left(v_body, 137) || '...'
                      else v_body end;
    for r in
      select distinct t.user_id
        from public.push_tokens t
       where p_user_id is null or t.user_id = p_user_id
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
    jsonb_build_object('broadcast', p_user_id is null, 'pushed', v_sent)
  );

  return jsonb_build_object('ok', true, 'id', v_id, 'pushed', v_sent);
end;
$$;

revoke all on function public.admin_send_team_message(uuid, text, boolean) from public, anon;
grant execute on function public.admin_send_team_message(uuid, text, boolean) to authenticated;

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

revoke all on function public.admin_list_team_messages(integer) from public, anon;
grant execute on function public.admin_list_team_messages(integer) to authenticated;

create or replace function public.admin_delete_team_message(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('admin');
  v_user  uuid;
begin
  delete from public.team_messages t where t.id = p_id returning t.user_id into v_user;
  if not found then
    raise exception 'message_not_found';
  end if;
  perform public.log_admin_action(v_admin, 'team_message_deleted', v_user, null, 'team_message', p_id::text);
end;
$$;

revoke all on function public.admin_delete_team_message(bigint) from public, anon;
grant execute on function public.admin_delete_team_message(bigint) to authenticated;

-- ---------- Premier message ----------
-- Un mot d'accueil à tout le monde, pour que la conversation existe dès
-- l'ouverture de l'app. Pas de push : il attend tranquillement dans la liste.
insert into public.team_messages (user_id, body)
select null,
       'Bienvenue sur Zola ! Ici, c''est l''équipe qui te parle. Tu recevras dans cette conversation nos nouveautés, nos conseils et les infos importantes. Une question ou un souci ? Va dans Paramètres, puis Signaler un problème. On te lit et on te répond vite. Belles rencontres !'
where not exists (select 1 from public.team_messages);
