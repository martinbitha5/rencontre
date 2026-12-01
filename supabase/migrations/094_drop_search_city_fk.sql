-- ---------------------------------------------------------------------------
-- 094 : correctif de 093, même cause que 085 (01/12/2026)
--
-- 093 avait ajouté une clé étrangère de profiles.search_city_id vers cities.
-- Comme en 084, une seconde clé vers cities rend ambiguës les lectures
-- « profiles -> cities(name) » de l'API (PostgREST). La clé est retirée ; la
-- ville choisie reste contrôlée par le trigger profiles_sync_search_scope
-- (ville inconnue ou d'un autre pays : remise à null).
-- ---------------------------------------------------------------------------

alter table public.profiles drop constraint if exists profiles_search_city_id_fkey;
