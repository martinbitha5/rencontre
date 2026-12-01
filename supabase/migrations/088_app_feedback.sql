-- ---------------------------------------------------------------------------
-- 088 : écrire à l'équipe depuis l'application, sans la quitter
--
-- Google Play (règle sur les normes de sécurité des enfants) exige un moyen
-- intégré à l'app pour envoyer un retour ou un signalement. Le bouton
-- Signaler d'un profil existait déjà, mais l'aide générale ouvrait la page
-- contact du site dans le navigateur. Rejet du 28/11/2026.
--
-- Pas de nouveau circuit, comme pour le formulaire du site (062) : le message
-- est rangé dans inbound_mail, dans la catégorie de l'adresse du sujet. Il
-- arrive dans l'onglet Courrier du backoffice, avec le même compteur et, pour
-- la sécurité des enfants, la même trace dans l'historique des actions.
-- La colonne source prend une troisième valeur : 'app'.
--
-- Réservé aux membres connectés : l'expéditeur est auth.uid(), son e-mail et
-- son prénom sont lus en base, le client ne les fournit pas.
-- Garde-fous : sujet dans une liste fermée, message de 10 à 4 000 caractères,
-- 5 envois par membre et par heure.
-- ---------------------------------------------------------------------------

alter table public.inbound_mail drop constraint if exists inbound_mail_source_check;
alter table public.inbound_mail
  add constraint inbound_mail_source_check check (source in ('mail', 'site', 'app'));

create index if not exists inbound_mail_app_recent_idx
  on public.inbound_mail ((raw->>'user_id'), created_at desc) where source = 'app';

create or replace function public.submit_app_feedback(
  p_topic   text,
  p_message text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_email    text;
  v_name     text;
  v_message  text := btrim(coalesce(p_message, ''));
  v_label    text;
  v_category text;
  v_to       text;
  v_subject  text;
  v_id       bigint;
begin
  if v_uid is null then
    return 'not_authenticated';
  end if;

  select t.label, t.category, t.address
    into v_label, v_category, v_to
  from (values
    ('securite',   'Sécurité d''un enfant',     'securite', 'securite@zola-rdc.com'),
    ('signalement','Signaler un comportement',  'support',  'support@zola-rdc.com'),
    ('compte',     'Souci avec mon compte',     'support',  'support@zola-rdc.com'),
    ('bug',        'Un bug dans l''application','support',  'support@zola-rdc.com'),
    ('idee',       'Une idée, un avis',         'contact',  'contact@zola-rdc.com'),
    ('autre',      'Autre chose',               'contact',  'contact@zola-rdc.com')
  ) as t(topic, label, category, address)
  where t.topic = p_topic;

  if v_label is null then
    return 'invalid_topic';
  end if;
  if length(v_message) < 10 or length(v_message) > 4000 then
    return 'invalid_message';
  end if;

  if (select count(*) from public.inbound_mail
       where source = 'app' and raw->>'user_id' = v_uid::text
         and created_at > now() - interval '1 hour') >= 5 then
    return 'too_many';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = v_uid;
  select left(coalesce(p.display_name, ''), 120) into v_name
    from public.profiles p where p.user_id = v_uid;
  v_name := coalesce(nullif(btrim(v_name), ''), 'Membre Zola');

  v_subject := left(format('[App] %s - %s', v_label, v_name), 500);

  insert into public.inbound_mail
    (message_id, mailbox, folder, from_name, from_address, to_addresses,
     subject, received_at, category, body_preview, source, raw)
  values (
    'app-' || gen_random_uuid()::text,
    'app', 'formulaire',
    v_name, v_email, array[v_to],
    v_subject, now(), v_category,
    left(
      'Besoin : ' || v_label || E'\n'
      || 'Membre : ' || v_name || E'\n'
      || 'E-mail : ' || coalesce(v_email, 'inconnu') || E'\n'
      || 'Identifiant : ' || v_uid::text || E'\n\n'
      || v_message,
      2000),
    'app',
    jsonb_build_object(
      'topic', p_topic, 'user_id', v_uid, 'name', v_name, 'email', v_email,
      'message', left(v_message, 4000))
  )
  returning id into v_id;

  if v_category = 'securite' then
    perform public.log_admin_action(
      null, 'inbound_mail_securite', null,
      format('Application, sécurité des enfants, envoyé par %s', coalesce(v_email, v_uid::text)),
      'inbound_mail', v_id::text,
      jsonb_build_object('from', v_email, 'user_id', v_uid, 'subject', v_subject, 'source', 'app'));
  end if;

  return 'ok';
end;
$$;

revoke all on function public.submit_app_feedback(text, text) from public, anon;
grant execute on function public.submit_app_feedback(text, text) to authenticated;
