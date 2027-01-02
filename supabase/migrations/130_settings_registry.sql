-- 130 — Registre des réglages de l'application (« comme le registre de Windows »)
--
-- Objectif : donner au backoffice un point unique pour LIRE et MODIFIER tous
-- les réglages produit, rangés en catégories (un arbre), chacun décrit par une
-- « valeur » (clé / libellé / type / valeur / description / rôle requis).
--
-- Principe d'architecture INCHANGÉ (voir 021, 022, 023) : le backoffice
-- n'écrit JAMAIS en direct. Tout passe par des RPC SECURITY DEFINER qui
--   1. vérifient le rôle de l'appelant (public.require_admin) ;
--   2. valident la clé contre une liste blanche et le type/plage de la valeur ;
--   3. écrivent dans la bonne table (economy_config / engagement_settings /
--      call_settings) ;
--   4. déposent une ligne d'audit (public.log_admin_action) avec l'ancienne et
--      la nouvelle valeur.
--
-- Rôles : tout ce qui touche au paiement / à l'économie en pièces (coûts,
-- récompenses, packs, mode gratuit, quotas liés aux pièces) est réservé au
-- PROPRIÉTAIRE ('owner'). Les limites de fréquence, relances et appels, qui ne
-- déverrouillent aucun achat, sont ouvertes aux ADMINISTRATEURS ('admin').
--
-- Ne casse PAS la logique free_mode (052) : le setter écrit seulement le
-- drapeau economy_config.free_mode, il ne supprime rien. Une vraie
-- réactivation payante suit la procédure du §12 de CLAUDE.md.

-- ---------------------------------------------------------------------------
-- 1. Source de vérité : la définition du registre (liste blanche)
-- ---------------------------------------------------------------------------
--
-- Une seule fonction décrit l'ensemble des réglages exposés. La lecture et
-- l'écriture s'appuient toutes deux dessus : impossible d'exposer ou d'écrire
-- une clé absente de cette liste.
--
-- Champs de chaque entrée :
--   key         clé technique (clé economy_config, ou nom de colonne pour les
--               tables à ligne unique engagement_settings / call_settings) ;
--   store       'economy_config' | 'engagement_settings' | 'call_settings' ;
--   category    catégorie affichée (branche de l'arbre) ;
--   label       libellé lisible ;
--   type        'bascule' (0/1) | 'nombre' | 'duree' ;
--   unit        unité affichée ('pièces', 'jours', 'heures', 'messages'…) ;
--   min, max    bornes de validation (ignorées pour 'bascule') ;
--   min_role    rôle minimum requis pour modifier : 'owner' | 'admin' ;
--   description explication affichée sous le réglage.

create or replace function public._settings_registry()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select $json$[
    {"key":"free_mode","store":"economy_config","category":"Monétisation","label":"Mode gratuit (paiement en pause)","type":"bascule","unit":"","min":0,"max":1,"min_role":"owner","description":"1 = application 100 % gratuite, tous les coûts ignorés. Réglage très sensible : une vraie réactivation payante suit la procédure de réactivation (CLAUDE.md §12), ce drapeau seul ne restaure pas la grille de prix."},
    {"key":"welcome_coins","store":"economy_config","category":"Monétisation","label":"Bonus de bienvenue à l'inscription","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Pièces créditées une fois au nouveau compte."},
    {"key":"free_dm_quota","store":"economy_config","category":"Monétisation","label":"Messages directs offerts (au total)","type":"nombre","unit":"messages","min":0,"max":1000000,"min_role":"owner","description":"Nombre de messages directs envoyés gratuitement avant que l'écriture en premier devienne payante."},
    {"key":"pack_diamond_days","store":"economy_config","category":"Monétisation","label":"Validité des pièces du pack Prestige","type":"duree","unit":"jours","min":0,"max":3650,"min_role":"owner","description":"Durée (en jours) au bout de laquelle les pièces du pack Prestige expirent. 0 = sans expiration."},

    {"key":"like_back_cost","store":"economy_config","category":"Coûts en pièces","label":"Liker en retour depuis Activité","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Coût pour liker en retour un profil qui vous a liké."},
    {"key":"dm_cost","store":"economy_config","category":"Coûts en pièces","label":"Message direct après le quota gratuit","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Coût pour écrire en premier une fois le quota de messages offerts épuisé."},
    {"key":"rewind_cost","store":"economy_config","category":"Coûts en pièces","label":"Liker un profil recalé (rewind)","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Coût pour reliker depuis l'historique un profil déjà écarté."},
    {"key":"incognito_cost","store":"economy_config","category":"Coûts en pièces","label":"Mode incognito","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Coût associé au mode incognito (0 quand l'abonnement gère l'incognito)."},
    {"key":"filter_online_cost","store":"economy_config","category":"Coûts en pièces","label":"Filtre « profils en ligne »","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Coût pour activer le filtre de recherche « en ligne »."},
    {"key":"filter_goals_cost","store":"economy_config","category":"Coûts en pièces","label":"Filtre « intentions »","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Coût pour activer le filtre de recherche « intentions »."},
    {"key":"filter_dm_cost","store":"economy_config","category":"Coûts en pièces","label":"Filtre « messages directs »","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Coût pour activer le filtre de recherche « messages directs »."},

    {"key":"reward_referral","store":"economy_config","category":"Récompenses","label":"Prime — filleul vérifié","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Pièces offertes au parrain quand son filleul vérifie son compte."},
    {"key":"reward_referred_bonus","store":"economy_config","category":"Récompenses","label":"Prime — bonus du filleul","type":"nombre","unit":"pièces","min":0,"max":1000000,"min_role":"owner","description":"Pièces offertes au filleul qui saisit un code de parrainage."},

    {"key":"free_daily_likes","store":"economy_config","category":"Limites de likes","label":"Likes par jour — compte non vérifié","type":"nombre","unit":"likes","min":0,"max":100000,"min_role":"admin","description":"Nombre de likes par jour pour un compte non vérifié. 0 = illimité. Aucun achat ne lève cette limite."},
    {"key":"verified_daily_likes","store":"economy_config","category":"Limites de likes","label":"Likes par jour — compte vérifié","type":"nombre","unit":"likes","min":0,"max":100000,"min_role":"admin","description":"Nombre de likes par jour pour un compte vérifié. 0 = illimité."},
    {"key":"free_daily_like_backs","store":"economy_config","category":"Limites de likes","label":"Likes en retour par jour — non vérifié","type":"nombre","unit":"likes","min":0,"max":100000,"min_role":"admin","description":"Nombre de likes EN RETOUR par jour pour un compte non vérifié. 0 = illimité."},
    {"key":"verified_daily_like_backs","store":"economy_config","category":"Limites de likes","label":"Likes en retour par jour — vérifié","type":"nombre","unit":"likes","min":0,"max":100000,"min_role":"admin","description":"Nombre de likes EN RETOUR par jour pour un compte vérifié. 0 = illimité."},

    {"key":"history_days","store":"economy_config","category":"Historique","label":"Fenêtre « Qui m'a liké »","type":"duree","unit":"jours","min":0,"max":3650,"min_role":"admin","description":"Nombre de jours pendant lesquels un like reçu reste visible. 0 = sans limite."},

    {"key":"nudges_enabled","store":"engagement_settings","category":"Relances (nudges)","label":"Relances activées","type":"bascule","unit":"","min":0,"max":1,"min_role":"admin","description":"1 = Zola envoie des notifications de relance aux membres inactifs."},
    {"key":"max_per_week","store":"engagement_settings","category":"Relances (nudges)","label":"Relances par semaine (maximum)","type":"nombre","unit":"par semaine","min":0,"max":7,"min_role":"admin","description":"Nombre maximum de relances par personne sur 7 jours glissants (jamais deux jours de suite)."},
    {"key":"inactive_hours","store":"engagement_settings","category":"Relances (nudges)","label":"Inactivité avant relance","type":"duree","unit":"heures","min":1,"max":720,"min_role":"admin","description":"Heures d'inactivité à partir desquelles un membre peut être relancé."},

    {"key":"calls_enabled","store":"call_settings","category":"Appels","label":"Appels activés","type":"bascule","unit":"","min":0,"max":1,"min_role":"admin","description":"1 = les appels audio/vidéo sont ouverts aux membres."},
    {"key":"monthly_units","store":"call_settings","category":"Appels","label":"Quota mensuel d'unités d'appel","type":"nombre","unit":"unités","min":0,"max":100000000,"min_role":"admin","description":"Enveloppe mensuelle d'unités Agora allouée aux appels."},
    {"key":"safety_units","store":"call_settings","category":"Appels","label":"Marge de sécurité","type":"nombre","unit":"unités","min":0,"max":100000000,"min_role":"admin","description":"Unités gardées en réserve : les appels sont coupés avant d'atteindre le quota brut."},
    {"key":"block_minutes","store":"call_settings","category":"Appels","label":"Durée d'un bloc d'appel réservé","type":"duree","unit":"minutes","min":1,"max":30,"min_role":"admin","description":"Taille (en minutes) d'un bloc de conversation réservé sous verrou au lancement d'un appel."}
  ]$json$::jsonb;
$$;

revoke execute on function public._settings_registry() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Lecture : tous les réglages groupés par catégorie
-- ---------------------------------------------------------------------------
--
-- Renvoie { my_role, categories: [ { category, items: [ { key, label, type,
-- unit, min, max, min_role, description, value, editable } ] } ] }.
-- 'value' est toujours un nombre (0/1 pour une bascule). 'editable' indique si
-- le rôle de l'appelant suffit à modifier ce réglage (pour griser le bouton).

create or replace function public.admin_settings_registry()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
  v_role  text := public.my_admin_role();
  v_eco   jsonb;
  v_eng   jsonb;
  v_call  jsonb;
  v_out   jsonb;
begin
  v_eco  := coalesce((select jsonb_object_agg(e.key, e.value) from public.economy_config e), '{}'::jsonb);
  v_eng  := coalesce((select to_jsonb(s) from public.engagement_settings s where s.id = 1), '{}'::jsonb);
  v_call := coalesce((select to_jsonb(c) from public.call_settings c where c.id = 1), '{}'::jsonb);

  with defs as (
    select d.elem, d.ord
    from jsonb_array_elements(public._settings_registry()) with ordinality as d(elem, ord)
  ),
  withval as (
    select
      d.ord,
      d.elem->>'category' as category,
      d.elem->>'min_role' as min_role,
      case d.elem->>'store'
        when 'economy_config'      then v_eco  -> (d.elem->>'key')
        when 'engagement_settings' then v_eng  -> (d.elem->>'key')
        when 'call_settings'       then v_call -> (d.elem->>'key')
      end as raw,
      d.elem as elem
    from defs d
  ),
  items as (
    select
      w.category,
      w.ord,
      jsonb_build_object(
        'key',         w.elem->>'key',
        'label',       w.elem->>'label',
        'type',        w.elem->>'type',
        'unit',        w.elem->>'unit',
        'min',         w.elem->'min',
        'max',         w.elem->'max',
        'min_role',    w.min_role,
        'description', w.elem->>'description',
        'value', case
                   when w.raw is null then null
                   when jsonb_typeof(w.raw) = 'boolean' then (case when w.raw::boolean then 1 else 0 end)::jsonb
                   else w.raw
                 end,
        'editable', (v_role = 'owner') or (v_role = 'admin' and w.min_role <> 'owner')
      ) as item
    from withval w
  ),
  grouped as (
    select i.category, min(i.ord) as o, jsonb_agg(i.item order by i.ord) as items
    from items i
    group by i.category
  )
  select jsonb_build_object(
    'my_role', v_role,
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('category', g.category, 'items', g.items) order by g.o)
      from grouped g
    ), '[]'::jsonb)
  ) into v_out;

  return v_out;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Écriture d'UN réglage
-- ---------------------------------------------------------------------------
--
-- Valide la clé contre la liste blanche, exige le rôle requis, contrôle le
-- type et la plage, écrit dans la bonne table, journalise ancienne/nouvelle
-- valeur. La valeur est toujours un entier (0/1 pour une bascule).

create or replace function public.admin_set_setting(p_key text, p_value bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_def       jsonb;
  v_role_need text;
  v_type      text;
  v_store     text;
  v_min       bigint;
  v_max       bigint;
  v_label     text;
  v_admin     uuid;
  v_old       bigint;
begin
  if p_key is null or btrim(p_key) = '' then
    raise exception 'unknown_setting';
  end if;

  select elem into v_def
  from jsonb_array_elements(public._settings_registry()) as t(elem)
  where elem->>'key' = p_key
  limit 1;

  if v_def is null then
    raise exception 'unknown_setting';
  end if;

  v_role_need := v_def->>'min_role';
  v_type      := v_def->>'type';
  v_store     := v_def->>'store';
  v_min       := (v_def->>'min')::bigint;
  v_max       := (v_def->>'max')::bigint;
  v_label     := v_def->>'label';

  -- Contrôle du rôle : 'owner' pour les clés sensibles, 'admin' sinon.
  v_admin := public.require_admin(case when v_role_need = 'owner' then 'owner' else 'admin' end);

  if p_value is null then
    raise exception 'value_required';
  end if;

  if v_type = 'bascule' then
    if p_value not in (0, 1) then
      raise exception 'invalid_value';
    end if;
  else
    if p_value < v_min or p_value > v_max then
      raise exception 'value_out_of_range';
    end if;
  end if;

  -- Écriture dans la bonne table. economy_config est générique ; les deux
  -- tables à ligne unique sont traitées colonne par colonne (liste fermée).
  if v_store = 'economy_config' then
    select value into v_old from public.economy_config where key = p_key;
    insert into public.economy_config (key, value)
    values (p_key, p_value::int)
    on conflict (key) do update set value = excluded.value;

  elsif p_key = 'nudges_enabled' then
    select case when nudges_enabled then 1 else 0 end into v_old
    from public.engagement_settings where id = 1;
    update public.engagement_settings
    set nudges_enabled = (p_value = 1), updated_at = now() where id = 1;

  elsif p_key = 'max_per_week' then
    select max_per_week into v_old from public.engagement_settings where id = 1;
    update public.engagement_settings
    set max_per_week = p_value::int, updated_at = now() where id = 1;

  elsif p_key = 'inactive_hours' then
    select inactive_hours into v_old from public.engagement_settings where id = 1;
    update public.engagement_settings
    set inactive_hours = p_value::int, updated_at = now() where id = 1;

  elsif p_key = 'calls_enabled' then
    select case when calls_enabled then 1 else 0 end into v_old
    from public.call_settings where id = 1;
    update public.call_settings
    set calls_enabled = (p_value = 1), updated_at = now() where id = 1;

  elsif p_key = 'monthly_units' then
    select monthly_units into v_old from public.call_settings where id = 1;
    update public.call_settings
    set monthly_units = p_value::int, updated_at = now() where id = 1;

  elsif p_key = 'safety_units' then
    select safety_units into v_old from public.call_settings where id = 1;
    update public.call_settings
    set safety_units = p_value::int, updated_at = now() where id = 1;

  elsif p_key = 'block_minutes' then
    select block_minutes into v_old from public.call_settings where id = 1;
    update public.call_settings
    set block_minutes = p_value::int, updated_at = now() where id = 1;

  else
    -- Clé dans la liste blanche mais sans branche d'écriture : incohérence
    -- de la définition, on refuse plutôt que d'écrire au mauvais endroit.
    raise exception 'unknown_setting';
  end if;

  perform public.log_admin_action(
    v_admin, 'setting_changed', null, v_label, 'setting', p_key,
    jsonb_build_object('key', p_key, 'old', v_old, 'new', p_value,
                       'label', v_label, 'min_role', v_role_need)
  );

  return jsonb_build_object('ok', true, 'key', p_key, 'value', p_value, 'old', v_old);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Droits d'exécution
-- ---------------------------------------------------------------------------

revoke execute on function public.admin_settings_registry() from public, anon;
revoke execute on function public.admin_set_setting(text, bigint) from public, anon;

grant execute on function public.admin_settings_registry() to authenticated;
grant execute on function public.admin_set_setting(text, bigint) to authenticated;
