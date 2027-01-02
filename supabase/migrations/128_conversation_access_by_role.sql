-- 128 — Accès aux conversations selon le rôle
--
-- Demande de l'owner. Jusqu'ici, tout membre de l'équipe (owner, admin,
-- moderator) pouvait ouvrir n'importe quelle conversation d'utilisateurs en
-- entier. Nouvelle règle :
--
--   • owner (propriétaire) : voit tout, n'importe quelle conversation, en
--     entier, comme avant.
--   • admin et moderator : ne peuvent ouvrir une conversation QUE si elle a
--     été signalée (il existe un signalement dont match_id = cette
--     conversation). Sinon : refus (forbidden_no_report).
--   • quand ils y ont droit, ils n'en voient que les 5 DERNIERS messages…
--   • …SAUF pour un signalement « mineur » (sécurité des enfants) : là, pour
--     pouvoir enquêter et signaler aux autorités, ils voient la conversation
--     entière.
--
-- On ne touche pas aux messages ni aux matches : on restreint seulement la
-- lecture dans admin_get_conversation. Chaque ouverture reste écrite au
-- journal d'audit (avec le rôle et si la vue était limitée). Le retour porte
-- « limited » pour que le backoffice affiche un bandeau explicatif.
--
-- Réversible : rejouer la version 023 de cette fonction rend l'accès complet
-- à toute l'équipe.

create or replace function public.admin_get_conversation(p_match_id uuid, p_limit integer default 300)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin     uuid := public.require_admin();
  v_role      text := public.my_admin_role();
  v_is_owner  boolean := (v_role = 'owner');
  v_has_report boolean;
  v_csae      boolean;
  v_limited   boolean := false;   -- true = borné aux 5 derniers messages
  v_limit     integer;
  v_match     public.matches;
  v_out       jsonb;
begin
  select * into v_match from public.matches where id = p_match_id;
  if v_match.id is null then
    raise exception 'match_not_found';
  end if;

  if not v_is_owner then
    -- La conversation doit avoir été signalée. On note au passage si l'un des
    -- signalements concerne un mineur (CSAE), ce qui ouvre la vue entière.
    select bool_or(true), bool_or(r.reason = 'mineur')
      into v_has_report, v_csae
    from public.reports r
    where r.match_id = p_match_id;

    if not coalesce(v_has_report, false) then
      raise exception 'forbidden_no_report' using errcode = '42501';
    end if;

    v_limited := not coalesce(v_csae, false);
  end if;

  -- Vue complète : propriétaire, ou signalement mineur. Sinon 5 messages.
  v_limit := case
    when v_limited then 5
    else least(greatest(coalesce(p_limit, 300), 1), 1000)
  end;

  perform public.log_admin_action(
    v_admin, 'conversation_read', v_match.user_a, null, 'match', p_match_id::text,
    jsonb_build_object('user_b', v_match.user_b, 'role', v_role, 'limited', v_limited)
  );

  select jsonb_build_object(
    'match', jsonb_build_object(
      'id', v_match.id, 'status', v_match.status, 'origin', v_match.origin,
      'is_active', v_match.is_active, 'created_at', v_match.created_at,
      'initiated_by', v_match.initiated_by
    ),
    -- Vue bornée aux 5 derniers messages (true) ou complète (false).
    'limited', v_limited,
    'participants', jsonb_build_object(
      'a', jsonb_build_object(
        'user_id', v_match.user_a,
        'display_name', (select p.display_name from public.profiles p where p.user_id = v_match.user_a),
        'photo', (select ph.storage_path from public.photos ph where ph.user_id = v_match.user_a order by ph.position limit 1)
      ),
      'b', jsonb_build_object(
        'user_id', v_match.user_b,
        'display_name', (select p.display_name from public.profiles p where p.user_id = v_match.user_b),
        'photo', (select ph.storage_path from public.photos ph where ph.user_id = v_match.user_b order by ph.position limit 1)
      )
    ),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'sender_id', g.sender_id, 'content', g.content,
        'kind', g.kind, 'media_path', g.media_path,
        'created_at', g.created_at, 'read_at', g.read_at
      ) order by g.created_at)
      from (
        select * from public.messages m
        where m.match_id = p_match_id
        order by m.created_at desc
        limit v_limit
      ) g
    ), '[]'::jsonb)
  ) into v_out;

  return v_out;
end;
$$;

revoke execute on function public.admin_get_conversation(uuid, integer) from public, anon;
grant execute on function public.admin_get_conversation(uuid, integer) to authenticated;
