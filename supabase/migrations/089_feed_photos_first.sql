-- ---------------------------------------------------------------------------
-- 089 : Rencontres montre d'abord les profils qui ont au moins 3 photos
--
-- L'app rappelle aux membres qui ont moins de 3 photos que leur profil ne
-- sera pas recommandé tant qu'ils n'en ajoutent pas (ProfileNudge). Cette
-- migration rend la promesse vraie : dans get_discovery_feed, les profils à
-- 3 photos ou plus passent devant, puis le tri par activité récente reste le
-- même à l'intérieur de chaque groupe.
--
-- Un profil à moins de 3 photos n'est pas caché : il arrive après les autres,
-- quand il n'y a plus assez de profils complets dans la zone.
--
-- Seule la clause de tri change. On la remplace dans la définition en base
-- plutôt que de recopier toute la fonction (083), pour ne rien écraser
-- d'autre. Le compte passe par l'index photos_user_idx (user_id, position).
-- ---------------------------------------------------------------------------

do $$
declare
  v_def text := pg_get_functiondef('public.get_discovery_feed(integer)'::regprocedure);
  v_old text := 'order by p.last_active_at desc';
  v_new text := 'order by ((select count(*) from public.photos ph3 where ph3.user_id = p.user_id) >= 3) desc, p.last_active_at desc';
begin
  if position(v_new in v_def) > 0 then
    return; -- déjà appliquée
  end if;
  if position(v_old in v_def) = 0 then
    raise exception 'get_discovery_feed : clause de tri introuvable, migration 089 à revoir';
  end if;
  execute replace(v_def, v_old, v_new);
end $$;
