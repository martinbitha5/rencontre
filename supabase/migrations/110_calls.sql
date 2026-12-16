-- ---------------------------------------------------------------------------
-- 110 : appels audio et vidéo dans la discussion (Agora)
--
-- Un appel n'existe qu'entre les deux membres d'un match ACTIF (pas un DM
-- resté sans réponse, pas un match défait, pas un blocage, pas un compte
-- banni). Le serveur porte tout l'état ; le client initie, répond, raccroche.
--
-- Cycle de vie d'une ligne de public.calls :
--   ringing  -> accepted -> ended     (appel abouti, durée comptée)
--   ringing  -> declined              (l'appelé refuse)
--   ringing  -> missed                (pas de réponse en 45 s, ou l'appelant
--                                      raccroche avant)
-- Les états finaux ne bougent plus.
--
-- La voix et l'image passent par Agora, jamais par nos serveurs. Le canal
-- Agora porte l'identifiant de l'appel ; le jeton qui y donne accès est signé
-- par la fonction Edge agora-token (certificat Agora côté serveur), qui
-- relit cette table avant de signer : seuls les deux membres de l'appel
-- l'obtiennent, l'appelé seulement après avoir décroché.
--
-- À la fin de chaque appel, une trace est posée dans la discussion : un
-- message kind = 'call', écrit par l'appelant, avec un texte lisible
-- (« Appel vidéo · 2 min », « Appel vidéo manqué ») que les versions de
-- l'app sans les appels affichent comme un message ordinaire, et l'aperçu
-- de la liste des discussions aussi. media_path décrit l'appel pour les
-- versions récentes : call/<id>/<audio|video>/<statut>/<secondes>.
-- Seul le serveur écrit ces messages : la politique d'insertion des clients
-- refuse kind = 'call'.
-- ---------------------------------------------------------------------------

create table if not exists public.calls (
  id          uuid primary key default gen_random_uuid(),
  match_id    uuid not null references public.matches(id) on delete cascade,
  caller_id   uuid not null references public.profiles(user_id) on delete cascade,
  callee_id   uuid not null references public.profiles(user_id) on delete cascade,
  video       boolean not null default true,
  status      text not null default 'ringing'
              check (status in ('ringing', 'accepted', 'declined', 'missed', 'ended')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  ended_at    timestamptz,
  ended_by    uuid,
  check (caller_id <> callee_id)
);

create index if not exists calls_callee_idx on public.calls (callee_id, created_at desc);
create index if not exists calls_caller_idx on public.calls (caller_id, created_at desc);
create index if not exists calls_match_idx on public.calls (match_id, created_at desc);

alter table public.calls enable row level security;

-- Lecture : les deux membres de l'appel. Aucune écriture directe : tout passe
-- par les fonctions ci-dessous.
drop policy if exists calls_select on public.calls;
create policy calls_select on public.calls
  for select to authenticated
  using (caller_id = (select auth.uid()) or callee_id = (select auth.uid()));

revoke insert, update, delete on public.calls from anon, authenticated;
grant select on public.calls to authenticated;

-- Temps réel : l'appelé voit arriver la sonnerie, l'appelant voit la réponse.
do $$
begin
  alter publication supabase_realtime add table public.calls;
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Messages : nouveau genre 'call', réservé au serveur
-- ---------------------------------------------------------------------------

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind = any (array['text', 'audio', 'image', 'video', 'call']));

-- Même politique qu'avant, plus kind <> 'call' : un client ne peut pas
-- fabriquer une fausse trace d'appel.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert
  with check (
    sender_id = (select auth.uid())
    and kind <> 'call'
    and not exists (
      select 1 from public.profiles me
       where me.user_id = (select auth.uid()) and me.is_banned
    )
    and exists (
      select 1 from public.matches m
       where m.id = messages.match_id
         and m.is_active
         and (m.user_a = (select auth.uid()) or m.user_b = (select auth.uid()))
         and not (m.status = 'pending' and m.initiated_by = (select auth.uid()))
         and not exists (
           select 1 from public.blocks b
            where (b.blocker_id = m.user_a and b.blocked_id = m.user_b)
               or (b.blocker_id = m.user_b and b.blocked_id = m.user_a)
         )
    )
  );

-- La trace d'appel ne déclenche pas la notification « nouveau message » :
-- l'appel a déjà sonné, et l'appel manqué a sa propre notification.
create or replace function public.notify_push_new_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'call' then
    return new;
  end if;
  perform public.push_edge_request(jsonb_build_object(
    'type', 'message',
    'match_id', new.match_id,
    'sender_id', new.sender_id,
    'kind', new.kind,
    'preview', left(btrim(new.content), 80)
  ));
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Fonctions internes
-- ---------------------------------------------------------------------------

-- Délai de sonnerie : au-delà, un appel non décroché est manqué.
create or replace function public.call_ring_seconds()
returns integer
language sql
immutable
set search_path = ''
as $$ select 45 $$;

-- Clôt un appel et pose sa trace dans la discussion. Ne fait rien si l'appel
-- est déjà clos (deux raccrochés simultanés, appel déjà expiré).
create or replace function public.finish_call(p_call_id uuid, p_status text, p_by uuid)
returns public.calls
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_call    public.calls;
  v_seconds integer := 0;
  v_label   text;
  v_content text;
begin
  if p_status not in ('declined', 'missed', 'ended') then
    raise exception 'bad_status';
  end if;

  select * into v_call from public.calls where id = p_call_id for update;
  if v_call.id is null then raise exception 'call_not_found'; end if;
  if v_call.status not in ('ringing', 'accepted') then
    return v_call;
  end if;

  -- Un appel décroché se termine toujours en « ended », quelle que soit la
  -- façon dont il a été raccroché.
  if v_call.status = 'accepted' then
    p_status := 'ended';
    v_seconds := greatest(0, floor(extract(epoch from now() - v_call.answered_at)))::integer;
  elsif p_status = 'ended' then
    p_status := 'missed';
  end if;

  update public.calls
     set status = p_status, ended_at = now(), ended_by = p_by
   where id = p_call_id
  returning * into v_call;

  v_label := case when v_call.video then 'Appel vidéo' else 'Appel audio' end;
  v_content := case p_status
    when 'ended' then v_label || ' · ' || case
      when v_seconds < 60 then v_seconds || ' s'
      when v_seconds < 3600 then (v_seconds / 60) || ' min'
      else (v_seconds / 3600) || ' h ' || lpad(((v_seconds % 3600) / 60)::text, 2, '0')
    end
    when 'declined' then v_label || ' refusé'
    else v_label || ' manqué'
  end;

  insert into public.messages (match_id, sender_id, content, kind, media_path)
  values (
    v_call.match_id,
    v_call.caller_id,
    v_content,
    'call',
    'call/' || v_call.id || '/' || case when v_call.video then 'video' else 'audio' end
      || '/' || p_status || '/' || v_seconds
  );

  if p_status = 'missed' then
    perform public.send_push_event(jsonb_build_object(
      'type', 'call_missed',
      'call_id', v_call.id,
      'match_id', v_call.match_id,
      'caller_id', v_call.caller_id,
      'callee_id', v_call.callee_id,
      'video', v_call.video
    ));
  end if;

  return v_call;
end $$;

revoke all on function public.finish_call(uuid, text, uuid) from public, anon, authenticated;

-- Sonneries oubliées (application fermée pendant l'appel) : tout appel
-- encore « ringing » au-delà du délai est clos comme manqué. Appelé au début
-- de chaque action, il n'y a pas de tâche planifiée dans ce projet.
create or replace function public.expire_calls_for(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    select id from public.calls
     where status = 'ringing'
       and (caller_id = p_user or callee_id = p_user)
       and created_at < now() - make_interval(secs => public.call_ring_seconds())
  loop
    perform public.finish_call(v_id, 'missed', null);
  end loop;
  -- Appel décroché resté ouvert plus de 4 h (application tuée sans
  -- raccrocher) : on le clôt pour qu'il ne rende pas la personne
  -- injoignable.
  for v_id in
    select id from public.calls
     where status = 'accepted'
       and (caller_id = p_user or callee_id = p_user)
       and answered_at < now() - interval '4 hours'
  loop
    perform public.finish_call(v_id, 'ended', null);
  end loop;
end $$;

revoke all on function public.expire_calls_for(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Actions du client
-- ---------------------------------------------------------------------------

-- Lancer un appel. Réponses : { status: 'ok', call_id }, ou
-- { status: 'not_allowed' | 'busy' | 'rate_limited' }.
create or replace function public.start_call(p_match_id uuid, p_video boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     uuid := auth.uid();
  v_match  public.matches;
  v_other  uuid;
  v_call   public.calls;
begin
  if v_me is null then raise exception 'not_authenticated'; end if;

  select * into v_match from public.matches where id = p_match_id;
  if v_match.id is null
     or not v_match.is_active
     or v_match.status <> 'active'
     or v_me not in (v_match.user_a, v_match.user_b) then
    return jsonb_build_object('status', 'not_allowed');
  end if;
  v_other := case when v_match.user_a = v_me then v_match.user_b else v_match.user_a end;

  if exists (
    select 1 from public.blocks b
     where (b.blocker_id = v_me and b.blocked_id = v_other)
        or (b.blocker_id = v_other and b.blocked_id = v_me)
  ) or exists (
    select 1 from public.profiles p
     where p.user_id in (v_me, v_other) and p.is_banned
  ) then
    return jsonb_build_object('status', 'not_allowed');
  end if;

  perform public.expire_calls_for(v_me);
  perform public.expire_calls_for(v_other);

  -- Garde-fou contre le harcèlement : 20 appels lancés par heure au plus.
  if (select count(*) from public.calls
       where caller_id = v_me and created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  -- Un appel de moi encore en cours (autre appareil, écran resté ouvert) :
  -- on le clôt avant d'en lancer un autre.
  perform public.finish_call(c.id, 'ended', v_me)
     from public.calls c
    where c.caller_id = v_me and c.status in ('ringing', 'accepted');

  -- L'autre personne est déjà en ligne (ou en train de sonner) avec
  -- quelqu'un : occupé.
  if exists (
    select 1 from public.calls c
     where (c.caller_id = v_other or c.callee_id = v_other)
       and c.status in ('ringing', 'accepted')
  ) then
    return jsonb_build_object('status', 'busy');
  end if;

  insert into public.calls (match_id, caller_id, callee_id, video)
  values (p_match_id, v_me, v_other, coalesce(p_video, true))
  returning * into v_call;

  perform public.send_push_event(jsonb_build_object(
    'type', 'incoming_call',
    'call_id', v_call.id,
    'match_id', v_call.match_id,
    'caller_id', v_me,
    'callee_id', v_other,
    'video', v_call.video
  ));

  return jsonb_build_object('status', 'ok', 'call_id', v_call.id);
end $$;

revoke all on function public.start_call(uuid, boolean) from public, anon;
grant execute on function public.start_call(uuid, boolean) to authenticated;

-- Décrocher ou refuser. Réponses : { status: 'accepted' | 'declined' |
-- 'expired' | 'not_allowed' }.
create or replace function public.answer_call(p_call_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_call public.calls;
begin
  if v_me is null then raise exception 'not_authenticated'; end if;

  select * into v_call from public.calls where id = p_call_id for update;
  if v_call.id is null or v_call.callee_id <> v_me then
    return jsonb_build_object('status', 'not_allowed');
  end if;
  if v_call.status <> 'ringing' then
    return jsonb_build_object('status', 'expired');
  end if;
  if v_call.created_at < now() - make_interval(secs => public.call_ring_seconds()) then
    perform public.finish_call(p_call_id, 'missed', null);
    return jsonb_build_object('status', 'expired');
  end if;

  if p_accept then
    update public.calls set status = 'accepted', answered_at = now() where id = p_call_id;
    return jsonb_build_object('status', 'accepted');
  end if;

  perform public.finish_call(p_call_id, 'declined', v_me);
  return jsonb_build_object('status', 'declined');
end $$;

revoke all on function public.answer_call(uuid, boolean) from public, anon;
grant execute on function public.answer_call(uuid, boolean) to authenticated;

-- Raccrocher (ou annuler avant la réponse, ou constater la fin de la
-- sonnerie). Renvoie le statut final de l'appel.
create or replace function public.end_call(p_call_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_call public.calls;
begin
  if v_me is null then raise exception 'not_authenticated'; end if;

  select * into v_call from public.calls where id = p_call_id;
  if v_call.id is null or v_me not in (v_call.caller_id, v_call.callee_id) then
    return jsonb_build_object('status', 'not_allowed');
  end if;

  -- L'appelé qui raccroche pendant la sonnerie refuse ; l'appelant qui
  -- raccroche avant la réponse laisse un appel manqué.
  v_call := public.finish_call(
    p_call_id,
    case when v_call.status = 'ringing' and v_me = v_call.callee_id then 'declined' else 'ended' end,
    v_me
  );
  return jsonb_build_object('status', v_call.status);
end $$;

revoke all on function public.end_call(uuid) from public, anon;
grant execute on function public.end_call(uuid) to authenticated;
