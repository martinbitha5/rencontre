-- ---------------------------------------------------------------------------
-- 121 : écrire un e-mail depuis le backoffice, suivre la conversation, et
--       rappel avant l'effacement d'un compte (30/12/2026)
--
-- 1. ENVOYÉS. outbound_mail garde chaque e-mail écrit depuis le backoffice
--    (fonction Edge admin-mail-reply, expéditeur support@zola-rdc.com). Lié au
--    compte du destinataire s'il en a un, et effacé avec lui.
-- 2. FILS. thread_id relie un e-mail, ses réponses et les nôtres. Il est
--    trouvé à la réception par In-Reply-To et References.
-- 3. TEXTE ENTIER. Hostinger n'envoie qu'environ 200 caractères ; le reste est
--    derrière un lien valable un jour, que le webhook lit à la réception.
--    inbound_mail.body porte ce texte.
-- 4. RAPPEL. Cinq jours avant l'effacement, un e-mail prévient la personne
--    (fonction Edge departure-reminder, chaque jour à 8 h UTC).
-- ---------------------------------------------------------------------------

-- 1 et 2. Envoyés et fils ----------------------------------------------------

create table if not exists public.outbound_mail (
  id               bigint generated always as identity primary key,
  thread_id        uuid not null default gen_random_uuid(),
  user_id          uuid references auth.users (id) on delete cascade,
  to_address       text not null,
  to_name          text,
  subject          text not null,
  body             text not null,
  sent_by          uuid references auth.users (id) on delete set null,
  brevo_message_id text,
  created_at       timestamptz not null default now()
);
create index if not exists outbound_mail_thread_idx on public.outbound_mail (thread_id);
create index if not exists outbound_mail_message_idx on public.outbound_mail (brevo_message_id);
create index if not exists outbound_mail_user_idx on public.outbound_mail (user_id);
create index if not exists outbound_mail_sent_by_idx on public.outbound_mail (sent_by);
alter table public.outbound_mail enable row level security;
revoke all on public.outbound_mail from public, anon, authenticated;
grant select, insert, update, delete on public.outbound_mail to service_role;

alter table public.inbound_mail
  add column if not exists thread_id uuid not null default gen_random_uuid(),
  add column if not exists is_answer boolean not null default false,
  add column if not exists body text;
create index if not exists inbound_mail_thread_idx on public.inbound_mail (thread_id);
create index if not exists inbound_mail_replies_message_idx on public.inbound_mail_replies (brevo_message_id);

alter table public.account_departures
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists reminder_message_id text;
grant select, update on public.account_departures to service_role;

-- 3. Réception ---------------------------------------------------------------

create or replace function public.record_inbound_mail(p_mail jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_to        text[];
  v_to_lower  text;
  v_category  text := 'other';
  v_subject   text := left(coalesce(p_mail->>'subject', ''), 500);
  v_refs      text[];
  v_thread    uuid;
  v_parent    text;     -- catégorie du courrier auquel on répond
  v_answer    boolean := false;
  v_id        bigint;
  v_inserted  boolean := false;
begin
  select coalesce(array_agg(lower(btrim(x))), '{}')
    into v_to
  from jsonb_array_elements_text(coalesce(p_mail->'to_addresses', '[]'::jsonb)) as x;
  v_to_lower := array_to_string(v_to, ',');

  -- À quoi répond ce message ? À un envoi, à une de nos réponses, à un rappel
  -- d'effacement, ou à un message déjà reçu du même fil.
  select array_agg(distinct r) into v_refs from (
    select btrim(p_mail->>'in_reply_to') as r
    union all
    select btrim(x) from jsonb_array_elements_text(
      case when jsonb_typeof(p_mail->'references') = 'array' then p_mail->'references' else '[]'::jsonb end) as x
  ) s where r <> '';

  if v_refs is not null then
    select t.thread_id, t.category, t.ours into v_thread, v_parent, v_answer from (
      select m.thread_id, m.category, true as ours, 1 as rank, r.id
        from public.inbound_mail_replies r join public.inbound_mail m on m.id = r.mail_id
       where r.brevo_message_id = any (v_refs)
      union all
      select o.thread_id, 'support', true, 2, o.id
        from public.outbound_mail o where o.brevo_message_id = any (v_refs)
      union all
      select gen_random_uuid(), 'support', true, 3, d.id
        from public.account_departures d where d.reminder_message_id = any (v_refs)
      union all
      select m.thread_id, m.category, m.is_answer, 4, m.id
        from public.inbound_mail m where m.message_id = any (v_refs)
    ) t order by t.rank, t.id desc limit 1;
  end if;

  if v_to_lower like '%partenaires@zola-rdc.com%' then
    v_category := 'partenaires';
  elsif v_to_lower like '%securite@zola-rdc.com%' then
    v_category := 'securite';
  elsif v_to_lower like '%contact@zola-rdc.com%' then
    v_category := 'contact';
  elsif v_parent is not null then
    v_category := v_parent;
  elsif v_to_lower like '%support@zola-rdc.com%' then
    if coalesce(p_mail->>'in_reply_to', '') <> ''
       or v_subject ilike 're:%tu es sur la liste%' then
      v_category := 'waitlist_reply';
    else
      v_category := 'support';
    end if;
  end if;

  insert into public.inbound_mail
    (message_id, mailbox, folder, uid, from_name, from_address, to_addresses,
     subject, received_at, category, body_preview, body, raw, thread_id, is_answer)
  values (
    nullif(btrim(coalesce(p_mail->>'message_id', '')), ''),
    nullif(p_mail->>'mailbox', ''),
    nullif(p_mail->>'folder', ''),
    nullif(p_mail->>'uid', '')::bigint,
    left(coalesce(p_mail->>'from_name', ''), 200),
    lower(left(coalesce(p_mail->>'from_address', ''), 254)),
    v_to,
    v_subject,
    nullif(p_mail->>'received_at', '')::timestamptz,
    v_category,
    nullif(left(coalesce(p_mail->>'body_preview', ''), 2000), ''),
    nullif(left(coalesce(p_mail->>'body', ''), 50000), ''),
    coalesce(p_mail->'raw', '{}'::jsonb),
    coalesce(v_thread, gen_random_uuid()),
    coalesce(v_answer, false)
  )
  on conflict do nothing
  returning id into v_id;
  v_inserted := v_id is not null;

  if v_inserted and v_category = 'securite' then
    perform public.log_admin_action(
      null, 'inbound_mail_securite', null,
      format('Message reçu sur securite@ de %s : « %s »',
        coalesce(nullif(p_mail->>'from_address', ''), 'expéditeur inconnu'), v_subject),
      'inbound_mail', v_id::text,
      jsonb_build_object('from', p_mail->>'from_address', 'subject', v_subject));
  end if;

  return jsonb_build_object('inserted', v_inserted, 'id', v_id, 'category', v_category);
end;
$$;

-- Tout un fil, dans l'ordre : m = reçu, o = écrit, r = réponse.
create or replace function public.mail_thread(p_thread uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'key', t.key, 'dir', t.dir, 'mail_id', t.mail_id, 'address', t.address, 'subject', t.subject,
      'body', t.body, 'at', t.at,
      'sent_by_email', (select u.email from auth.users u where u.id = t.sent_by)
    ) order by t.at, t.key), '[]'::jsonb)
  from (
    select 'm' || m.id as key, 'in' as dir, m.id as mail_id, m.from_address as address, m.subject,
           coalesce(m.body, m.body_preview) as body, coalesce(m.received_at, m.created_at) as at, null::uuid as sent_by
      from public.inbound_mail m where m.thread_id = p_thread and m.deleted_at is null
    union all
    select 'r' || r.id, 'out', r.mail_id, r.to_address, r.subject, r.body, r.created_at, r.sent_by
      from public.inbound_mail_replies r join public.inbound_mail m on m.id = r.mail_id
     where m.thread_id = p_thread
    union all
    select 'o' || o.id, 'out', null, o.to_address, o.subject, o.body, o.created_at, o.sent_by
      from public.outbound_mail o where o.thread_id = p_thread
  ) t;
$$;
revoke execute on function public.mail_thread(uuid) from public, anon, authenticated;

-- La lecture et la liste : mêmes fonctions, quelques champs de plus.
do $patch$
declare
  v_old text;
  v_new text;
begin
  v_old := pg_get_functiondef('public.admin_get_inbound_mail(bigint)'::regprocedure);
  if v_old not like '%mail_thread%' then
    v_new := replace(v_old, '''body'', v_mail.body_preview,',
      '''body'', coalesce(v_mail.body, v_mail.body_preview),
    ''truncated'', v_mail.source = ''mail'' and v_mail.body is null and length(v_mail.body_preview) >= 180,
    ''thread'', public.mail_thread(v_mail.thread_id),');
    if v_new = v_old then raise exception '121 : admin_get_inbound_mail a changé'; end if;
    execute v_new;
  end if;

  v_old := pg_get_functiondef('public.admin_list_inbound_mail(text, integer)'::regprocedure);
  if v_old not like '%is_answer%' then
    v_new := replace(v_old, '''read_at'', m.read_at,', '''read_at'', m.read_at,
      ''is_answer'', m.is_answer,');
    if v_new = v_old then raise exception '121 : admin_list_inbound_mail a changé'; end if;
    execute v_new;
  end if;

  v_old := pg_get_functiondef('public.admin_list_departures(text, integer, integer)'::regprocedure);
  if v_old not like '%reminder_sent_at%' then
    v_new := replace(v_old, '''purge_at'', g.purge_at,', '''purge_at'', g.purge_at,
        ''reminder_sent_at'', g.reminder_sent_at,');
    if v_new = v_old then raise exception '121 : admin_list_departures a changé'; end if;
    execute v_new;
  end if;
end $patch$;

-- Dossier « Envoyés » : e-mails écrits et réponses.
create or replace function public.admin_list_sent_mail(p_limit integer default 300)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin uuid := public.require_admin();
begin
  return jsonb_build_object('items', (
    select coalesce(jsonb_agg(jsonb_build_object(
        'key', t.key, 'mail_id', t.mail_id, 'outbound_id', t.outbound_id,
        'to_address', t.to_address, 'to_name', t.to_name, 'subject', t.subject,
        'body_preview', left(t.body, 300), 'created_at', t.created_at,
        'answers', (select count(*) from public.inbound_mail m
                     where m.thread_id = t.thread_id and m.is_answer and m.deleted_at is null
                       and m.created_at > t.created_at)
      ) order by t.created_at desc), '[]'::jsonb)
    from (
      select * from (
        select 'o' || o.id as key, null::bigint as mail_id, o.id as outbound_id, o.to_address, o.to_name,
               o.subject, o.body, o.created_at, o.thread_id
          from public.outbound_mail o
        union all
        select 'r' || r.id, r.mail_id, null, r.to_address, m.from_name, r.subject, r.body, r.created_at, m.thread_id
          from public.inbound_mail_replies r join public.inbound_mail m on m.id = r.mail_id
         where m.deleted_at is null
      ) s order by s.created_at desc limit greatest(1, least(coalesce(p_limit, 300), 1000))
    ) t));
end $$;

create or replace function public.admin_get_sent_mail(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin uuid := public.require_admin();
  v_mail  public.outbound_mail%rowtype;
begin
  select * into v_mail from public.outbound_mail where id = p_id;
  if v_mail.id is null then raise exception 'courrier_introuvable'; end if;
  return jsonb_build_object(
    'id', v_mail.id, 'user_id', v_mail.user_id, 'to_address', v_mail.to_address, 'to_name', v_mail.to_name,
    'subject', v_mail.subject, 'body', v_mail.body, 'created_at', v_mail.created_at,
    'sent_by_email', (select u.email from auth.users u where u.id = v_mail.sent_by),
    'thread', public.mail_thread(v_mail.thread_id));
end $$;

-- Écrire à n'importe quelle adresse au nom de Zola : administrateurs, pas
-- modérateurs. Appelée par admin-mail-reply avec le jeton de la personne.
create or replace function public.admin_can_send_mail()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.require_admin('admin') is not null;
$$;

revoke execute on function public.admin_list_sent_mail(integer) from public, anon;
revoke execute on function public.admin_get_sent_mail(bigint) from public, anon;
revoke execute on function public.admin_can_send_mail() from public, anon;
grant execute on function public.admin_list_sent_mail(integer) to authenticated;
grant execute on function public.admin_get_sent_mail(bigint) to authenticated;
grant execute on function public.admin_can_send_mail() to authenticated;

-- 4. Rappel avant l'effacement -----------------------------------------------

create or replace function public.due_departures()
returns table (departure_id bigint, email text, display_name text, purge_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, u.email::text, p.display_name, p.purge_at
    from public.account_departures d
    join public.profiles p on p.user_id = d.user_id
    join auth.users u on u.id = d.user_id
   where d.outcome = 'open' and d.kind = 'deleted' and d.reminder_sent_at is null
     and p.account_status = 'deleting' and not p.is_banned
     and p.purge_at > now() and p.purge_at <= now() + interval '5 days'
     and coalesce(u.email, '') <> '';
$$;

-- Réserve les rappels à envoyer : un second appel simultané ne les revoit pas.
-- Un envoi raté remet reminder_sent_at à null, donc il repart le lendemain.
create or replace function public.claim_departure_reminders()
returns table (departure_id bigint, email text, display_name text, purge_at timestamptz)
language sql volatile security definer set search_path = '' as $$
  with due as (select * from public.due_departures()),
  claimed as (
    update public.account_departures d set reminder_sent_at = now()
      from due where d.id = due.departure_id and d.reminder_sent_at is null
    returning d.id
  )
  select due.* from due join claimed on claimed.id = due.departure_id;
$$;

create or replace function public.send_departure_reminders()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url    text;
  v_secret text;
begin
  if not exists (select 1 from public.due_departures()) then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_secret';
  if v_url is null or v_secret is null then
    raise warning 'send_departure_reminders : configuration absente';
    return;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/send-push/?$', '/departure-reminder'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
end $$;

revoke execute on function public.due_departures() from public, anon, authenticated;
revoke execute on function public.claim_departure_reminders() from public, anon, authenticated;
revoke execute on function public.send_departure_reminders() from public, anon, authenticated;
grant execute on function public.claim_departure_reminders() to service_role;

select cron.schedule('zola-departure-reminders', '0 8 * * *', 'select public.send_departure_reminders()');
