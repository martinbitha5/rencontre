-- ---------------------------------------------------------------------------
-- 091 : modifier un message envoyé, et une trace quand il est supprimé
--       (01/12/2026)
--
-- Modifier : l'auteur d'un message TEXTE peut en changer le contenu. La ligne
-- garde sa place et son heure ; edited_at est posé, l'app affiche « modifié »
-- sous la bulle. Seule la fonction edit_message() écrit : aucune politique
-- UPDATE n'est ouverte sur messages, un client ne peut rien réécrire d'autre
-- (ni l'expéditeur, ni la conversation, ni la date).
--
-- Supprimer : la ligne n'est plus effacée. delete_message() la vide (texte
-- remplacé par « Message supprimé », média détaché, réactions retirées) et
-- pose deleted_at. Les deux personnes voient alors « Message supprimé » à la
-- place de la bulle, comme dans les messageries : on sait qu'un message a été
-- retiré, sans en voir le contenu. kind repasse à 'text' pour que les
-- anciennes versions de l'app affichent elles aussi ce texte.
--
-- Le fichier d'un média supprimé est retiré du stockage par l'app (même
-- personne, politiques *_delete_own des buckets), la fonction renvoie son
-- chemin pour cela.
--
-- La politique messages_delete_own (014) reste en place pour les versions de
-- l'app antérieures : elles effacent encore la ligne, sans trace.
-- ---------------------------------------------------------------------------

alter table public.messages
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;

comment on column public.messages.edited_at is
  'Dernière modification du texte par son auteur (edit_message). null = jamais modifié.';
comment on column public.messages.deleted_at is
  'Suppression par son auteur (delete_message). Le contenu est vidé, la ligne reste comme trace.';

grant select (edited_at, deleted_at) on public.messages to authenticated;

-- ---------- Modifier ----------
create or replace function public.edit_message(p_message_id bigint, p_content text)
returns public.messages
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_content text := btrim(coalesce(p_content, ''));
  v_row public.messages;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_content = '' then
    raise exception 'empty_message' using errcode = '22023';
  end if;
  if char_length(v_content) > 2000 then
    raise exception 'message_too_long' using errcode = '22023';
  end if;

  update public.messages
     set content = v_content,
         edited_at = now()
   where id = p_message_id
     and sender_id = v_uid
     and kind = 'text'
     and deleted_at is null
  returning * into v_row;

  if v_row.id is null then
    raise exception 'message_not_editable' using errcode = '42501';
  end if;
  return v_row;
end $function$;

revoke all on function public.edit_message(bigint, text) from public, anon;
grant execute on function public.edit_message(bigint, text) to authenticated;

-- ---------- Supprimer (avec trace) ----------
create or replace function public.delete_message(p_message_id bigint)
returns table (id bigint, kind text, media_path text)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_kind text;
  v_media text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Ancien type et média, lus avant d'être effacés : l'app en a besoin pour
  -- retirer le fichier du bon bucket.
  select m.kind::text, m.media_path into v_kind, v_media
    from public.messages m
   where m.id = p_message_id
     and m.sender_id = v_uid
     and m.deleted_at is null
   for update;

  if not found then
    raise exception 'message_not_deletable' using errcode = '42501';
  end if;

  delete from public.message_reactions r where r.message_id = p_message_id;

  update public.messages m
     set content = 'Message supprimé',
         kind = 'text',
         media_path = null,
         edited_at = null,
         deleted_at = now()
   where m.id = p_message_id;

  return query select p_message_id, v_kind, v_media;
end $function$;

revoke all on function public.delete_message(bigint) from public, anon;
grant execute on function public.delete_message(bigint) to authenticated;
