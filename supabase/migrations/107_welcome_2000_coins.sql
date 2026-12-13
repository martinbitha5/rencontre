-- 107 : bonus de bienvenue porté de 400 à 2 000 pièces (décision du 10/12/2026).
--
-- welcome_coins est lu par ensure_wallet() à la création du portefeuille :
-- seuls les nouveaux comptes reçoivent 2 000 pièces, les soldes existants ne
-- bougent pas. La clé n'est pas dans economy_config_paid_backup : le rollback
-- du mode gratuit (052) ne la touche donc pas.
insert into public.economy_config (key, value)
values ('welcome_coins', 2000)
on conflict (key) do update set value = excluded.value;
