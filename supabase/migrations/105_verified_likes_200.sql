-- ---------------------------------------------------------------------------
-- 105 : 200 likes par jour pour un compte vérifié (13/12/2026)
--
-- Le quota d'un compte vérifié passe de 100 (migration 102) à 200 likes par
-- jour. Un compte non vérifié reste à 25. like_quota() lit cette valeur :
-- rien d'autre à changer côté serveur. Déjà appliqué en production à la main
-- le 13/12/2026, ce fichier garde le dépôt aligné (rejouable).
-- ---------------------------------------------------------------------------

update public.economy_config set value = 200 where key = 'verified_daily_likes';
