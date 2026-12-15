-- ---------------------------------------------------------------------------
-- 109 : filtres et répartitions dans la page Utilisateurs du backoffice
--       (15/12/2026)
--
-- admin_list_users() accepte en plus : sexe, pays, ville, tranche d'âge,
-- intention et compte vérifié. Elle renvoie, en plus du total et de la page,
-- la répartition des comptes filtrés par sexe, par ville, par intention et
-- par tranche d'âge, plus la liste des villes pour le menu déroulant.
-- Les anciens appels (4 paramètres nommés) restent valides : les nouveaux
-- paramètres ont tous une valeur par défaut.
-- ---------------------------------------------------------------------------

drop function if exists public.admin_list_users(text, text, integer, integer);

create or replace function public.admin_list_users(
  p_search   text    default null,
  p_filter   text    default 'all',
  p_limit    integer default 50,
  p_offset   integer default 0,
  p_gender   text    default null,   -- 'homme' | 'femme' | 'none' (non renseigné)
  p_country  text    default null,   -- 'CD' | 'CG'
  p_city_id  integer default null,   -- -1 : ville non renseignée
  p_age_min  integer default null,
  p_age_max  integer default null,
  p_goal     text    default null,   -- relationship_goal, 'none' : non renseigné
  p_verified boolean default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
  v_lim   integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_off   integer := greatest(coalesce(p_offset, 0), 0);
  v_pubid text := 'DW-' || upper(regexp_replace(btrim(coalesce(p_search, '')), '^\s*(dw|DW)[-_ ]?', '', 'i'));
  v_out   jsonb;
begin
  with base as (
    select p.user_id, p.public_id, p.display_name, p.birth_date, p.gender, p.city_id,
           p.relationship_goal,
           p.is_banned, p.shadowbanned, p.is_verified, p.is_onboarded,
           p.created_at, p.last_active_at, p.warnings_count,
           case when p.birth_date is null then null
                else extract(year from age(p.birth_date))::int end as age
    from public.profiles p
    left join public.cities c on c.id = p.city_id
    where (p_search is null or p_search = ''
           or p.display_name ilike '%' || p_search || '%'
           or p.user_id::text = p_search
           or p.public_id = v_pubid
           or exists (select 1 from auth.users u
                      where u.id = p.user_id and u.email ilike '%' || p_search || '%'))
      and (coalesce(p_filter, 'all') = 'all'
           or (p_filter = 'banned' and p.is_banned)
           or (p_filter = 'shadowbanned' and p.shadowbanned)
           or (p_filter = 'warned' and p.warnings_count > 0)
           or (p_filter = 'reported' and exists (
                 select 1 from public.reports r
                 where r.reported_id = p.user_id and r.status in ('pending', 'in_review')))
           or (p_filter = 'new' and p.created_at > now() - interval '7 days')
           or (p_filter = 'incomplete' and not p.is_onboarded)
           or (p_filter = 'premium' and exists (
                 select 1 from public.entitlements e
                 where e.user_id = p.user_id and e.is_premium)))
      and (p_gender is null
           or (p_gender = 'none' and p.gender is null)
           or p.gender::text = p_gender)
      and (p_country is null or c.country = p_country)
      and (p_city_id is null
           or (p_city_id = -1 and p.city_id is null)
           or p.city_id = p_city_id)
      and (p_age_min is null or p.birth_date <= (current_date - make_interval(years => p_age_min)))
      and (p_age_max is null or p.birth_date >  (current_date - make_interval(years => p_age_max + 1)))
      and (p_goal is null
           or (p_goal = 'none' and p.relationship_goal is null)
           or p.relationship_goal = p_goal)
      and (p_verified is null or p.is_verified = p_verified)
  ),
  page as (
    select b.*, row_number() over (order by b.created_at desc) as rn
    from base b
    order by b.created_at desc
    limit v_lim offset v_off
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'by_gender', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
        select coalesce(b.gender::text, 'none') as k, count(*) as n from base b group by 1) x),
    'by_goal', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
        select coalesce(b.relationship_goal, 'none') as k, count(*) as n from base b group by 1) x),
    'by_age', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
        select case when b.age is null then 'none'
                    when b.age < 25 then '18-24'
                    when b.age < 35 then '25-34'
                    when b.age < 45 then '35-44'
                    when b.age < 55 then '45-54'
                    else '55+' end as k,
               count(*) as n
        from base b group by 1) x),
    'by_city', (select coalesce(jsonb_agg(jsonb_build_object(
          'city_id', x.city_id, 'name', x.name, 'country', x.country, 'n', x.n)
          order by x.n desc, x.name), '[]'::jsonb)
        from (select b.city_id, c.name, c.country, count(*) as n
              from base b left join public.cities c on c.id = b.city_id
              group by b.city_id, c.name, c.country) x),
    'cities', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', c.id, 'name', c.name, 'country', c.country) order by c.country, c.name), '[]'::jsonb)
        from public.cities c),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', pg.user_id,
      'public_id', pg.public_id,
      'display_name', pg.display_name,
      'age', pg.age,
      'gender', pg.gender,
      'city', (select c.name from public.cities c where c.id = pg.city_id),
      'photo', (select ph.storage_path from public.photos ph
                where ph.user_id = pg.user_id order by ph.position limit 1),
      'is_banned', pg.is_banned,
      'shadowbanned', pg.shadowbanned,
      'is_verified', pg.is_verified,
      'is_onboarded', pg.is_onboarded,
      'warnings_count', pg.warnings_count,
      'created_at', pg.created_at,
      'last_active_at', pg.last_active_at,
      'open_reports', (select count(*) from public.reports r
                       where r.reported_id = pg.user_id and r.status in ('pending', 'in_review'))
    ) order by pg.rn), '[]'::jsonb) from page pg)
  ) into v_out;

  return coalesce(v_out, jsonb_build_object('total', 0, 'items', '[]'::jsonb));
end;
$$;

revoke execute on function public.admin_list_users(text, text, integer, integer, text, text, integer, integer, integer, text, boolean) from public, anon;
grant execute on function public.admin_list_users(text, text, integer, integer, text, text, integer, integer, integer, text, boolean) to authenticated;
