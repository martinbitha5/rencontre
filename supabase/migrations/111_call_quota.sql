-- ---------------------------------------------------------------------------
-- 111 : quota mensuel Agora pour les appels (16/12/2026)
--
-- Le compte Agora gratuit offre 10 000 minutes standard par mois. Une minute
-- « standard » se paie en unités selon ce que reçoit chaque participant :
--   audio 1 unité, vidéo HD 4 unités, vidéo Full HD 9 unités,
-- par minute ET par participant. L'app plafonne la vidéo en HD (640 x 360,
-- voir Call.tsx), un appel vidéo vaut donc 4 unités par minute et par
-- personne, 8 pour les deux.
--
-- Le serveur tient la comptabilité, jamais le téléphone :
--   - call_settings       : interrupteur des appels, quota, marge, bloc ;
--   - call_usage          : une ligne par appel (sonnerie, conversation,
--                           unités, réservation), illisible par les clients ;
--   - call_usage_months   : un compteur par mois (UTC). Le mois suivant
--                           démarre une nouvelle ligne : le compteur repart de
--                           zéro sans effacer l'historique.
--
-- Pas de dépassement, même avec des appels simultanés : avant de faire
-- sonner, start_call RÉSERVE, sous le verrou de la ligne du mois, la sonnerie
-- (1 unité) et un premier bloc de conversation (5 minutes). Le jeton Agora ne
-- vaut que jusqu'à la fin du bloc réservé ; l'app en redemande un avant
-- l'échéance et call_token_grant() prolonge d'un bloc s'il reste de quoi. Sans
-- prolongation le jeton expire et Agora coupe l'appel. Ce qui reste disponible
-- = quota - marge - consommé - réservé par les appels en cours. Le consommé
-- retenu est le plus élevé de notre compte et de celui d'Agora (API Usage,
-- relue par la fonction agora-token au plus une fois par heure).
--
-- Quota épuisé (ou appels coupés au backoffice) : l'appel est créé mais
-- marqué « blocked ». L'autre personne n'en voit rien (ni ligne lisible, ni
-- temps réel, ni notification), aucun jeton Agora n'est signé, aucune trace
-- n'est posée dans la discussion. L'appelant voit l'écran d'appel sonner puis
-- « Pas de réponse », comme un appel sans réponse. Aucun message ne parle du
-- quota.
-- ---------------------------------------------------------------------------

create table if not exists public.call_settings (
  id            smallint primary key default 1 check (id = 1),
  calls_enabled boolean not null default true,
  monthly_units integer not null default 10000 check (monthly_units >= 0),
  safety_units  integer not null default 500 check (safety_units >= 0),
  block_minutes integer not null default 5 check (block_minutes between 1 and 30),
  updated_at    timestamptz not null default now(),
  updated_by    uuid
);
insert into public.call_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.call_usage_months (
  month           date primary key,
  calls           integer not null default 0,
  audio_seconds   bigint not null default 0,
  video_seconds   bigint not null default 0,
  ring_seconds    bigint not null default 0,
  units           integer not null default 0,
  blocked_calls   integer not null default 0,
  agora_units     integer,
  agora_detail    jsonb,
  agora_synced_at timestamptz,
  updated_at      timestamptz not null default now()
);

create table if not exists public.call_usage (
  call_id         uuid primary key references public.calls(id) on delete cascade,
  month           date not null,
  video           boolean not null,
  blocked         boolean not null default false,
  block_reason    text check (block_reason in ('disabled', 'quota')),
  caller_token_at timestamptz,
  callee_token_at timestamptz,
  reserved_units  integer not null default 0,
  reserved_until  timestamptz,
  ring_seconds    integer,
  talk_seconds    integer,
  units           integer,
  finalized_at    timestamptz
);
create index if not exists call_usage_open_idx on public.call_usage (call_id) where finalized_at is null;
create index if not exists call_usage_month_idx on public.call_usage (month);

-- Aucune de ces tables n'est lisible par l'app : tout passe par les fonctions.
alter table public.call_settings enable row level security;
alter table public.call_usage_months enable row level security;
alter table public.call_usage enable row level security;
revoke all on public.call_settings, public.call_usage_months, public.call_usage from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Calcul
-- ---------------------------------------------------------------------------

create or replace function public.call_month(p_at timestamptz default now())
returns date
language sql
stable
set search_path = ''
as $$ select (date_trunc('month', p_at at time zone 'UTC'))::date $$;

-- Unités d'un appel : la sonnerie compte l'appelant seul dans le canal (audio),
-- la conversation compte les deux participants. Chaque tranche entamée d'une
-- minute compte en entier : le compte est toujours au-dessus du réel.
create or replace function public.call_units(p_video boolean, p_ring integer, p_talk integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select (case when coalesce(p_ring, 0) > 0 then ceil(p_ring / 60.0)::integer else 0 end)
       + (case when coalesce(p_talk, 0) > 0
               then 2 * ceil(p_talk / 60.0)::integer * (case when p_video then 4 else 1 end)
               else 0 end)
$$;

-- Prend le verrou du mois (une ligne, créée au besoin) et dit ce qu'il reste.
-- Tout appelant de cette fonction est sérialisé : deux appels lancés à la
-- même seconde ne peuvent pas réserver deux fois la même marge.
create or replace function public.call_quota_lock(p_month date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month    date := coalesce(p_month, public.call_month());
  v_set      public.call_settings;
  v_row      public.call_usage_months;
  v_used     integer;
  v_reserved integer;
begin
  insert into public.call_usage_months (month) values (v_month) on conflict (month) do nothing;
  select * into v_row from public.call_usage_months where month = v_month for update;
  select * into v_set from public.call_settings where id = 1;

  v_used := greatest(v_row.units, coalesce(v_row.agora_units, 0));
  -- Tous les appels encore ouverts, quel que soit leur mois de départ.
  select coalesce(sum(reserved_units), 0)::integer into v_reserved
    from public.call_usage where finalized_at is null and not blocked;

  return jsonb_build_object(
    'month', v_month,
    'enabled', v_set.calls_enabled,
    'monthly_units', v_set.monthly_units,
    'safety_units', v_set.safety_units,
    'block_minutes', v_set.block_minutes,
    'used', v_used,
    'reserved', v_reserved,
    'available', v_set.monthly_units - v_set.safety_units - v_used - v_reserved
  );
end $$;

revoke all on function public.call_quota_lock(date) from public, anon, authenticated;

-- Visibilité d'un appel pour l'utilisateur connecté : l'appelant voit
-- toujours le sien ; l'appelé ne voit pas un appel bloqué.
create or replace function public.call_visible(p_call_id uuid, p_caller uuid, p_callee uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_caller = (select auth.uid())
      or (p_callee = (select auth.uid())
          and not exists (select 1 from public.call_usage u where u.call_id = p_call_id and u.blocked))
$$;

revoke all on function public.call_visible(uuid, uuid, uuid) from public, anon;
grant execute on function public.call_visible(uuid, uuid, uuid) to authenticated;

drop policy if exists calls_select on public.calls;
create policy calls_select on public.calls
  for select to authenticated
  using (public.call_visible(id, caller_id, callee_id));

-- ---------------------------------------------------------------------------
-- Clôture d'un appel : trace dans la discussion (110) + comptabilité (111)
-- ---------------------------------------------------------------------------

create or replace function public.finish_call(p_call_id uuid, p_status text, p_by uuid)
returns public.calls
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_call    public.calls;
  v_usage   public.call_usage;
  v_seconds integer := 0;
  v_ring    integer := 0;
  v_talk    integer := 0;
  v_units   integer := 0;
  v_cap     timestamptz;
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
  select * into v_usage from public.call_usage where call_id = p_call_id for update;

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

  -- Appel bloqué (quota, appels coupés) : rien n'est passé par Agora, rien
  -- n'est écrit chez l'autre personne.
  if v_usage.blocked then
    update public.call_usage
       set reserved_units = 0, ring_seconds = 0, talk_seconds = 0, units = 0, finalized_at = now()
     where call_id = p_call_id;
    insert into public.call_usage_months (month) values (v_usage.month) on conflict (month) do nothing;
    update public.call_usage_months
       set blocked_calls = blocked_calls + 1, updated_at = now()
     where month = v_usage.month;
    return v_call;
  end if;

  -- Comptabilité : temps passé dans le canal Agora, borné par la fin du
  -- dernier jeton signé (au-delà, Agora a coupé la connexion).
  if v_usage.call_id is not null then
    v_cap := coalesce(v_usage.reserved_until, now());
    if v_usage.caller_token_at is not null then
      v_ring := greatest(0, floor(extract(epoch from
        least(coalesce(v_call.answered_at, now()), v_cap, now()) - v_usage.caller_token_at)))::integer;
    end if;
    if v_call.answered_at is not null then
      v_talk := greatest(0, floor(extract(epoch from least(now(), v_cap) - v_call.answered_at)))::integer;
    end if;
    v_units := public.call_units(v_usage.video, v_ring, v_talk);

    update public.call_usage
       set ring_seconds = v_ring, talk_seconds = v_talk, units = v_units,
           reserved_units = 0, finalized_at = now()
     where call_id = p_call_id;

    insert into public.call_usage_months (month) values (v_usage.month) on conflict (month) do nothing;
    update public.call_usage_months
       set calls = calls + 1,
           audio_seconds = audio_seconds + case when v_usage.video then 0 else v_talk end,
           video_seconds = video_seconds + case when v_usage.video then v_talk else 0 end,
           ring_seconds = ring_seconds + v_ring,
           units = units + v_units,
           updated_at = now()
     where month = v_usage.month;
  end if;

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

-- Sonneries oubliées et appels dont le jeton a expiré (application tuée sans
-- raccrocher) : clos au passage suivant, il n'y a pas de tâche planifiée.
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
    select c.id from public.calls c
     where c.status = 'ringing'
       and (c.caller_id = p_user or c.callee_id = p_user)
       and c.created_at < now() - make_interval(secs => public.call_ring_seconds())
  loop
    perform public.finish_call(v_id, 'missed', null);
  end loop;
  for v_id in
    select c.id from public.calls c
      left join public.call_usage u on u.call_id = c.id
     where c.status = 'accepted'
       and (c.caller_id = p_user or c.callee_id = p_user)
       and (c.answered_at < now() - interval '4 hours'
            or u.reserved_until < now() - interval '1 minute')
  loop
    perform public.finish_call(v_id, 'ended', null);
  end loop;
end $$;

revoke all on function public.expire_calls_for(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Actions du client (110), avec le contrôle du quota
-- ---------------------------------------------------------------------------

create or replace function public.start_call(p_match_id uuid, p_video boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me      uuid := auth.uid();
  v_match   public.matches;
  v_other   uuid;
  v_call    public.calls;
  v_video   boolean := coalesce(p_video, true);
  v_quota   jsonb;
  v_need    integer;
  v_blocked boolean;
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

  if (select count(*) from public.calls
       where caller_id = v_me and created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  perform public.finish_call(c.id, 'ended', v_me)
     from public.calls c
    where c.caller_id = v_me and c.status in ('ringing', 'accepted');

  -- Un appel bloqué ne rend personne « occupé » : l'autre n'en sait rien.
  if exists (
    select 1 from public.calls c
     where (c.caller_id = v_other or c.callee_id = v_other)
       and c.status in ('ringing', 'accepted')
       and not exists (select 1 from public.call_usage u where u.call_id = c.id and u.blocked)
  ) then
    return jsonb_build_object('status', 'busy');
  end if;

  -- Quota : sonnerie + premier bloc de conversation, réservés sous verrou.
  v_quota := public.call_quota_lock(null);
  v_need := public.call_units(v_video, public.call_ring_seconds(), (v_quota->>'block_minutes')::integer * 60);
  v_blocked := not (v_quota->>'enabled')::boolean or (v_quota->>'available')::integer < v_need;

  insert into public.calls (match_id, caller_id, callee_id, video)
  values (p_match_id, v_me, v_other, v_video)
  returning * into v_call;

  insert into public.call_usage (call_id, month, video, blocked, block_reason, reserved_units, reserved_until)
  values (
    v_call.id,
    (v_quota->>'month')::date,
    v_video,
    v_blocked,
    case when not v_blocked then null
         when not (v_quota->>'enabled')::boolean then 'disabled'
         else 'quota' end,
    case when v_blocked then 0 else v_need end,
    case when v_blocked then null
         else now() + make_interval(secs => public.call_ring_seconds() + (v_quota->>'block_minutes')::integer * 60) end
  );

  if not v_blocked then
    perform public.send_push_event(jsonb_build_object(
      'type', 'incoming_call',
      'call_id', v_call.id,
      'match_id', v_call.match_id,
      'caller_id', v_me,
      'callee_id', v_other,
      'video', v_call.video
    ));
  end if;

  -- Même réponse dans les deux cas : l'app ne sait pas que l'appel est bloqué.
  return jsonb_build_object('status', 'ok', 'call_id', v_call.id);
end $$;

revoke all on function public.start_call(uuid, boolean) from public, anon;
grant execute on function public.start_call(uuid, boolean) to authenticated;

create or replace function public.answer_call(p_call_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me    uuid := auth.uid();
  v_call  public.calls;
  v_usage public.call_usage;
  v_block integer;
begin
  if v_me is null then raise exception 'not_authenticated'; end if;

  select * into v_call from public.calls where id = p_call_id for update;
  if v_call.id is null or v_call.callee_id <> v_me then
    return jsonb_build_object('status', 'not_allowed');
  end if;
  select * into v_usage from public.call_usage where call_id = p_call_id for update;
  if v_usage.blocked then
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
    -- Le bloc réservé court à partir du décroché.
    if v_usage.call_id is not null then
      select block_minutes into v_block from public.call_settings where id = 1;
      update public.call_usage
         set reserved_until = greatest(coalesce(reserved_until, now()), now() + make_interval(mins => v_block))
       where call_id = p_call_id;
    end if;
    return jsonb_build_object('status', 'accepted');
  end if;

  perform public.finish_call(p_call_id, 'declined', v_me);
  return jsonb_build_object('status', 'declined');
end $$;

revoke all on function public.answer_call(uuid, boolean) from public, anon;
grant execute on function public.answer_call(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Autorisation de signer un jeton Agora (fonction agora-token, service_role)
-- ---------------------------------------------------------------------------
-- Réponses : { status: 'ok', uid, peer_uid, ttl } ou { status: 'unavailable'
-- | 'not_allowed' | 'not_found' }. 'unavailable' = appel bloqué ou quota
-- épuisé à la prolongation : aucun jeton n'est signé.
create or replace function public.call_token_grant(p_call_id uuid, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_call   public.calls;
  v_usage  public.call_usage;
  v_caller boolean;
  v_quota  jsonb;
  v_block  integer;
  v_need   integer;
  v_ttl    integer;
begin
  select * into v_call from public.calls where id = p_call_id for update;
  if v_call.id is null then return jsonb_build_object('status', 'not_found'); end if;
  if p_user not in (v_call.caller_id, v_call.callee_id) then
    return jsonb_build_object('status', 'not_allowed');
  end if;
  v_caller := p_user = v_call.caller_id;

  select * into v_usage from public.call_usage where call_id = p_call_id for update;
  if v_usage.call_id is null or v_usage.blocked then
    return jsonb_build_object('status', 'unavailable');
  end if;

  if not ((v_caller and v_call.status in ('ringing', 'accepted'))
          or (not v_caller and v_call.status = 'accepted')) then
    return jsonb_build_object('status', 'not_allowed', 'call_status', v_call.status);
  end if;

  -- Moins de 3 minutes avant la fin du bloc : on réserve le suivant.
  if v_usage.reserved_until < now() + interval '3 minutes' then
    v_quota := public.call_quota_lock(null);
    v_block := (v_quota->>'block_minutes')::integer;
    v_need := public.call_units(v_usage.video, 0, v_block * 60);
    if (v_quota->>'enabled')::boolean and (v_quota->>'available')::integer >= v_need then
      update public.call_usage
         set reserved_units = reserved_units + v_need,
             reserved_until = greatest(reserved_until, now()) + make_interval(mins => v_block)
       where call_id = p_call_id
      returning * into v_usage;
    elsif v_usage.reserved_until < now() + interval '20 seconds' then
      return jsonb_build_object('status', 'unavailable');
    end if;
  end if;

  update public.call_usage
     set caller_token_at = case when v_caller then coalesce(caller_token_at, now()) else caller_token_at end,
         callee_token_at = case when v_caller then callee_token_at else coalesce(callee_token_at, now()) end
   where call_id = p_call_id;

  v_ttl := greatest(30, floor(extract(epoch from v_usage.reserved_until - now())))::integer;
  return jsonb_build_object(
    'status', 'ok',
    'uid', case when v_caller then 1 else 2 end,
    'peer_uid', case when v_caller then 2 else 1 end,
    'ttl', v_ttl
  );
end $$;

revoke all on function public.call_token_grant(uuid, uuid) from public, anon, authenticated;
grant execute on function public.call_token_grant(uuid, uuid) to service_role;

-- Consommation relevée chez Agora (API Usage) pour un mois, écrite par la
-- fonction agora-token. Le plus élevé des deux comptes fait foi.
create or replace function public.call_quota_set_agora(p_month date, p_units integer, p_detail jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.call_usage_months (month) values (p_month) on conflict (month) do nothing;
  update public.call_usage_months
     set agora_units = greatest(0, p_units), agora_detail = p_detail,
         agora_synced_at = now(), updated_at = now()
   where month = p_month;
end $$;

revoke all on function public.call_quota_set_agora(date, integer, jsonb) from public, anon, authenticated;
grant execute on function public.call_quota_set_agora(date, integer, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Backoffice
-- ---------------------------------------------------------------------------

create or replace function public.admin_call_quota()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin    uuid := public.require_admin();
  v_month    date := public.call_month();
  v_set      public.call_settings;
  v_row      public.call_usage_months;
  v_used     integer;
  v_reserved integer;
  v_open     integer;
begin
  select * into v_set from public.call_settings where id = 1;
  select * into v_row from public.call_usage_months where month = v_month;
  v_used := greatest(coalesce(v_row.units, 0), coalesce(v_row.agora_units, 0));
  select coalesce(sum(reserved_units), 0)::integer, count(*)::integer into v_reserved, v_open
    from public.call_usage where finalized_at is null and not blocked;

  return jsonb_build_object(
    'month', v_month,
    'settings', jsonb_build_object(
      'calls_enabled', v_set.calls_enabled,
      'monthly_units', v_set.monthly_units,
      'safety_units', v_set.safety_units,
      'block_minutes', v_set.block_minutes,
      'updated_at', v_set.updated_at
    ),
    'current', jsonb_build_object(
      'calls', coalesce(v_row.calls, 0),
      'blocked_calls', coalesce(v_row.blocked_calls, 0),
      'audio_minutes', round(coalesce(v_row.audio_seconds, 0) / 60.0),
      'video_minutes', round(coalesce(v_row.video_seconds, 0) / 60.0),
      'ring_minutes', round(coalesce(v_row.ring_seconds, 0) / 60.0),
      'units_local', coalesce(v_row.units, 0),
      'units_agora', v_row.agora_units,
      'agora_detail', v_row.agora_detail,
      'agora_synced_at', v_row.agora_synced_at,
      'units_used', v_used,
      'units_reserved', v_reserved,
      'open_calls', v_open,
      'units_remaining', greatest(0, v_set.monthly_units - v_used),
      'units_available', greatest(0, v_set.monthly_units - v_set.safety_units - v_used - v_reserved)
    ),
    'months', coalesce((
      select jsonb_agg(jsonb_build_object(
        'month', m.month,
        'calls', m.calls,
        'blocked_calls', m.blocked_calls,
        'audio_minutes', round(m.audio_seconds / 60.0),
        'video_minutes', round(m.video_seconds / 60.0),
        'units', m.units,
        'units_agora', m.agora_units
      ) order by m.month desc)
      from (select * from public.call_usage_months order by month desc limit 12) m
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.admin_call_quota() from public, anon;
grant execute on function public.admin_call_quota() to authenticated;

create or replace function public.admin_set_calls_enabled(p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('admin');
begin
  update public.call_settings
     set calls_enabled = coalesce(p_on, false), updated_at = now(), updated_by = v_admin
   where id = 1;
  perform public.log_admin_action(
    v_admin, case when p_on then 'calls_enabled' else 'calls_disabled' end,
    null, null, 'settings', 'calls'
  );
  return jsonb_build_object('ok', true, 'calls_enabled', coalesce(p_on, false));
end $$;

revoke all on function public.admin_set_calls_enabled(boolean) from public, anon;
grant execute on function public.admin_set_calls_enabled(boolean) to authenticated;

create or replace function public.admin_set_call_quota(p_monthly_units integer, p_safety_units integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin('owner');
begin
  if p_monthly_units is null or p_monthly_units < 0
     or p_safety_units is null or p_safety_units < 0 or p_safety_units > p_monthly_units then
    raise exception 'bad_value';
  end if;
  update public.call_settings
     set monthly_units = p_monthly_units, safety_units = p_safety_units,
         updated_at = now(), updated_by = v_admin
   where id = 1;
  perform public.log_admin_action(
    v_admin, 'call_quota_updated', null, null, 'settings', 'calls',
    jsonb_build_object('monthly_units', p_monthly_units, 'safety_units', p_safety_units)
  );
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.admin_set_call_quota(integer, integer) from public, anon;
grant execute on function public.admin_set_call_quota(integer, integer) to authenticated;
