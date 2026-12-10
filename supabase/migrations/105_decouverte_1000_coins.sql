-- 105 : le pack Découverte passe de 800 à 1 000 pièces (grille du 10/12/2026).
--
-- Seul le montant crédité pour un achat store (RevenueCat) vit en base ; le
-- crédit Mobile Money suit pawapay-checkout, qui pose payment_orders.coins.
-- On remplace uniquement la valeur 800 dans credit_revenuecat_purchase(),
-- le reste de la fonction de 059 est repris tel quel.
do $$
declare
  v_def text;
begin
  select pg_get_functiondef(p.oid) into v_def
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'credit_revenuecat_purchase';

  if v_def is null then
    raise exception 'credit_revenuecat_purchase introuvable : appliquer 059 d''abord';
  end if;

  if position('v_coin_amount := 800;' in v_def) = 0 then
    raise notice 'Découverte déjà recalée, rien à faire';
    return;
  end if;

  execute replace(v_def, 'v_coin_amount := 800;', 'v_coin_amount := 1000;');
end $$;
