-- ---------------------------------------------------------------------------
-- 100 : offres de l'équipe Zola, sur un écran dédié (07/12/2026)
--
-- Un message de l'équipe peut être une OFFRE : il porte un titre
-- (offer_title) et, au choix, une image (offer_image_url, déposée depuis le
-- backoffice dans le stockage public « blog », dossier offers/). Dans la
-- conversation, la bulle montre un bouton « Voir l'offre » qui ouvre un écran
-- dédié : image, titre, texte, date de fin, puis le bouton d'action
-- (cta_label → cta_url, migration 099) s'il y en a un.
--
-- Un message simple garde son bouton direct, comme en 099.
-- ---------------------------------------------------------------------------

alter table public.team_messages
  add column if not exists offer_title     text,
  add column if not exists offer_image_url text;

alter table public.team_messages drop constraint if exists team_messages_offer_check;
alter table public.team_messages add constraint team_messages_offer_check check (
  (offer_title is null and offer_image_url is null)
  or (
    char_length(btrim(offer_title)) between 1 and 80
    and (offer_image_url is null
         or (char_length(offer_image_url) <= 500 and offer_image_url like 'https://%'))
  )
);

grant select (id, user_id, body, created_at, cta_label, cta_url, expires_at, offer_title, offer_image_url)
  on public.team_messages to authenticated;

-- Le type de retour change : la fonction est recréée.
drop function if exists public.get_team_messages();

create function public.get_team_messages()
returns table (
  id bigint,
  body text,
  created_at timestamptz,
  cta_label text,
  cta_url text,
  expires_at timestamptz,
  offer_title text,
  offer_image_url text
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
    select t.id, t.body, greatest(t.created_at, v_opens), t.cta_label, t.cta_url, t.expires_at,
           t.offer_title, t.offer_image_url
      from public.team_messages t
     where public.team_message_visible(v_uid, t.user_id, t.created_at, t.for_newcomers, t.expires_at)
     order by greatest(t.created_at, v_opens), t.id
     limit 200;
end;
$$;

revoke all on function public.get_team_messages() from public, anon;
grant execute on function public.get_team_messages() to authenticated;

drop function if exists public.admin_send_team_message(uuid, text, boolean, text, text, timestamptz, boolean);

create or replace function public.admin_send_team_message(
  p_user_id         uuid,
  p_body            text,
  p_push            boolean default true,
  p_cta_label       text default null,
  p_cta_url         text default null,
  p_expires_at      timestamptz default null,
  p_for_newcomers   boolean default false,
  p_offer_title     text default null,
  p_offer_image_url text default null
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
  v_title text := nullif(btrim(coalesce(p_offer_title, '')), '');
  v_image text := nullif(btrim(coalesce(p_offer_image_url, '')), '');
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
  if v_image is not null and v_title is null then
    raise exception 'offer_title_required';
  end if;
  if v_title is not null and char_length(v_title) > 80 then
    raise exception 'offer_title_too_long';
  end if;
  if v_image is not null and v_image not like 'https://%' then
    raise exception 'offer_image_invalid';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'expires_in_past';
  end if;
  if p_user_id is not null
     and not exists (select 1 from public.profiles p where p.user_id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  insert into public.team_messages
    (user_id, body, author_id, cta_label, cta_url, expires_at, for_newcomers, offer_title, offer_image_url)
  values (p_user_id, v_body, v_admin, v_label, v_url, p_expires_at,
          p_user_id is null and coalesce(p_for_newcomers, false), v_title, v_image)
  returning id into v_id;

  -- Push seulement à qui voit déjà la conversation (délai d'accueil, 099).
  -- Une offre ouvre directement son écran depuis la notification.
  if p_push then
    v_preview := coalesce(v_title || ' : ', '') || v_body;
    v_preview := case when char_length(v_preview) > 140
                      then left(v_preview, 137) || '...'
                      else v_preview end;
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
        'url', case when v_title is not null then '/offer/' || v_id else '/team' end
      ));
      v_sent := v_sent + 1;
    end loop;
  end if;

  perform public.log_admin_action(
    v_admin, 'team_message_sent', p_user_id, null, 'team_message', v_id::text,
    jsonb_build_object('broadcast', p_user_id is null, 'pushed', v_sent,
                       'cta', v_url, 'expires_at', p_expires_at, 'offer', v_title)
  );

  return jsonb_build_object('ok', true, 'id', v_id, 'pushed', v_sent);
end;
$$;

revoke all on function public.admin_send_team_message(uuid, text, boolean, text, text, timestamptz, boolean, text, text) from public, anon;
grant execute on function public.admin_send_team_message(uuid, text, boolean, text, text, timestamptz, boolean, text, text) to authenticated;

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
               t.offer_title, t.offer_image_url,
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
