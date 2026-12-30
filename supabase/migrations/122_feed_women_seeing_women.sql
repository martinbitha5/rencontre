-- ---------------------------------------------------------------------------
-- 122 : une femme qui veut voir des femmes voit toutes les femmes (31/12/2026)
--
-- Avant, le fil Rencontres exigeait la réciprocité : une femme qui choisit
-- « des femmes » ne voyait que celles qui avaient fait le même choix, donc
-- personne.
--
-- Maintenant, pour elle seule, les femmes qui cherchent des hommes
-- apparaissent aussi. Leur tranche d'âge, réglée pour des hommes, ne les
-- écarte pas ; celle de la femme qui regarde s'applique toujours, comme tous
-- ses autres filtres. Une femme qui cherche des femmes garde la réciprocité
-- d'âge. Rien ne change pour les autres comptes : le fil des femmes qui
-- cherchent des hommes ne montre toujours que des hommes.
--
-- Toute nouvelle version de get_discovery_feed doit garder cette condition.
-- ---------------------------------------------------------------------------

do $mig$
declare
  v_def text := replace(pg_get_functiondef('public.get_discovery_feed(integer)'::regprocedure), E'\r', '');
  c_look constant text := '    and p.looking_for = me.gender' || E'\n';
  c_age  constant text := '    and p.age_min <= my_age' || E'\n' || '    and p.age_max >= my_age' || E'\n';
begin
  -- Les deux conditions doivent s'y trouver une seule fois, sinon on s'arrête.
  if length(v_def) - length(replace(v_def, c_look, '')) <> length(c_look)
     or length(v_def) - length(replace(v_def, c_age, '')) <> length(c_age) then
    raise exception 'get_discovery_feed : version inattendue, migration 122 arrêtée';
  end if;

  v_def := replace(v_def, c_age, '');
  v_def := replace(v_def, c_look,
    '    and ((p.looking_for = me.gender and p.age_min <= my_age and p.age_max >= my_age)' || E'\n' ||
    '      or (me.gender = ''femme'' and me.looking_for = ''femme'' and p.looking_for = ''homme''))' || E'\n');
  execute v_def;
end
$mig$;
