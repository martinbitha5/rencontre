-- ---------------------------------------------------------------------------
-- 095 : la ville de recherche peut être dans l'un ou l'autre Congo (01/12/2026)
--
-- Zola couvre la RDC et le Congo-Brazzaville. Dans les filtres, la ligne
-- « Voir aussi l'autre Congo » disparaît : on tape simplement le nom d'une
-- ville, de l'un ou l'autre pays, et Rencontres montre les profils de là-bas.
--
--   search_city_id   toute ville active des deux Congos (null = ma ville).
--   « tout le pays »  le pays de la ville cherchée, pas forcément le mien.
--
-- other_congo_enabled / other_congo_city_id (084) restent lus par le fil
-- pour les anciennes versions de l'app ; la nouvelle version les remet à
-- false / null en enregistrant les filtres.
-- ---------------------------------------------------------------------------

create or replace function public.profiles_sync_search_scope()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_mine text;
  v_other text;
begin
  if new.search_scope = 'both' then
    new.search_scope := 'country';
    new.other_congo_enabled := true;
  end if;

  if tg_op = 'UPDATE' and new.search_scope is distinct from old.search_scope then
    new.search_whole_country := new.search_scope <> 'city';
  elsif tg_op = 'UPDATE' and new.search_whole_country is distinct from old.search_whole_country then
    new.search_scope := case when new.search_whole_country then 'country' else 'city' end;
  end if;

  if new.other_congo_city_id is not null then
    select country into v_mine from public.cities where id = new.city_id;
    select country into v_other from public.cities where id = new.other_congo_city_id;
    if v_other is null or v_other = v_mine then
      new.other_congo_city_id := null;
    end if;
  end if;

  -- Ville de recherche : n'importe quelle ville connue des deux Congos.
  -- Choisir sa propre ville revient à null.
  if new.search_city_id is not null then
    if new.search_city_id = new.city_id
       or not exists (select 1 from public.cities c where c.id = new.search_city_id) then
      new.search_city_id := null;
    end if;
  end if;
  return new;
end $function$;

create or replace function public.get_discovery_feed(p_limit integer default 20)
 returns table(user_id uuid, display_name text, birth_date date, gender gender, city_name text, bio text, photos jsonb, last_active_at timestamp with time zone, height_cm smallint, job_title text, education text, relationship_goal text, has_children text, wants_children text, smoking text, drinking text, religion text, commune text, languages text[], interests text[], is_verified boolean, country text)
 language plpgsql
 stable security definer
 set search_path to ''
 set plan_cache_mode to 'force_custom_plan'
as $function$
#variable_conflict use_column
declare
  me             public.profiles%rowtype;
  my_age         int;
  my_country     text;
  search_city    smallint;
  search_country text;
  d_min          date;
  d_max          date;
begin
  select * into me from public.profiles p where p.user_id = (select auth.uid());

  if me.user_id is null or not me.is_onboarded or me.is_banned then
    return;
  end if;

  select ci.country into my_country from public.cities ci where ci.id = me.city_id;
  -- Où l'on cherche : la ville choisie dans les filtres, sinon la mienne ;
  -- « tout le pays » veut dire le pays de cette ville.
  search_city := coalesce(me.search_city_id, me.city_id);
  select ci.country into search_country from public.cities ci where ci.id = search_city;
  search_country := coalesce(search_country, my_country, 'CD');

  my_age := extract(year from age(me.birth_date))::int;
  d_min  := (current_date - ((me.age_max + 1) || ' years')::interval)::date;
  d_max  := (current_date - (me.age_min || ' years')::interval)::date;

  return query
  select p.user_id, p.display_name, p.birth_date, p.gender, c.name, p.bio,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', ph.id, 'path', ph.storage_path) order by ph.position)
      from public.photos ph where ph.user_id = p.user_id
    ), '[]'::jsonb),
    case when p.incognito or not p.show_online then null else p.last_active_at end,
    p.height_cm, p.job_title, p.education, p.relationship_goal,
    p.has_children, p.wants_children, p.smoking, p.drinking,
    p.religion, p.commune, p.languages, p.interests,
    p.is_verified,
    c.country
  from public.profiles p
  join public.cities c on c.id = p.city_id
  where p.user_id <> me.user_id
    and p.is_onboarded and not p.is_banned
    and not p.shadowbanned
    and not p.incognito
    and (p.city_id = search_city
      or (me.search_scope <> 'city' and c.country = search_country)
      or (me.other_congo_enabled
          and c.country <> coalesce(my_country, 'CD')
          and (me.other_congo_city_id is null or p.city_id = me.other_congo_city_id)))
    and p.gender = me.looking_for
    and p.looking_for = me.gender
    and p.birth_date >  d_min
    and p.birth_date <= d_max
    and p.age_min <= my_age
    and p.age_max >= my_age
    and (me.filter_goals is null or p.relationship_goal = any(me.filter_goals))
    and (me.filter_religions is null or p.religion = any(me.filter_religions))
    and (me.filter_has_children is null or p.has_children = me.filter_has_children)
    and (me.filter_smoking is null
      or (me.filter_smoking = 'non' and p.smoking = 'jamais')
      or (me.filter_smoking = 'oui' and p.smoking in ('parfois', 'souvent')))
    and (not me.filter_online_only or (p.show_online and p.last_active_at > now() - interval '15 minutes'))
    and (not me.filter_verified_only or p.is_verified)
    and not exists (
      select 1 from public.swipes s
      where s.swiper_id = me.user_id and s.target_id = p.user_id
    )
    and not exists (
      select 1 from public.favorites f
      where f.user_id = me.user_id and f.target_id = p.user_id
    )
    and not exists (
      select 1 from public.matches m
      where m.user_a = least(me.user_id, p.user_id)
        and m.user_b = greatest(me.user_id, p.user_id)
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = me.user_id and b.blocked_id = p.user_id)
         or (b.blocker_id = p.user_id and b.blocked_id = me.user_id)
    )
  order by ((select count(*) from public.photos ph3 where ph3.user_id = p.user_id) >= 3) desc, p.last_active_at desc
  limit least(greatest(p_limit, 1), 50);
end;
$function$;
