-- ============================================================================
-- Las pecheras del evento.
--
-- En el fútbol amateur los equipos no tienen escudo: tienen color de pechera.
-- Nadie dice "el equipo A", dicen "los de naranja". Cada evento elige dos y el
-- partido los hereda, igual que ya hereda cancha, horario y los parámetros de
-- match_settings.sql.
--
-- Se guarda el ID, no el color: "naranja", no "#F25C05". Si mañana hay que
-- corregir un tono porque se ve mal en el tema oscuro, se cambia en
-- src/utils/bibs.ts y se arregla en toda la app, sin una migración de datos.
--
-- Nullable a propósito: un evento viejo que nunca eligió cae en el par por
-- defecto (naranja y negro) del lado del cliente. Ningún backfill.
-- ============================================================================

alter table events  add column if not exists bib_a text;
alter table events  add column if not exists bib_b text;
alter table matches add column if not exists bib_a text;
alter table matches add column if not exists bib_b text;

-- Las escrituras de estas columnas ya están cubiertas: `events` y `matches`
-- tienen policies de UPDATE por organizador/admin (rls_policies.sql), y esto
-- son columnas más de esas mismas filas.

-- ----------------------------------------------------------------------------
-- El veedor arma su JSON campo por campo, así que las pecheras hay que sumarlas
-- a mano: si no, la pantalla pública mostraría siempre el par por defecto y los
-- equipos se verían de otro color que en la app.
-- ----------------------------------------------------------------------------
create or replace function get_live_by_viewer_token(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match matches;
begin
  select * into v_match from matches where viewer_token = p_token;
  if v_match.id is null then
    return null;
  end if;

  return json_build_object(
    'match', json_build_object(
      'id', v_match.id,
      'status', v_match.status,
      'match_date', v_match.match_date,
      'start_time', v_match.start_time,
      'started_at', v_match.started_at,
      'estimated_duration_minutes', v_match.estimated_duration_minutes,
      'team_a_name', v_match.team_a_name,
      'team_b_name', v_match.team_b_name,
      'bib_a', v_match.bib_a,
      'bib_b', v_match.bib_b,
      'formation_a', v_match.formation_a,
      'formation_b', v_match.formation_b,
      'location_name', v_match.location_name
    ),
    'participants', coalesce((
      select json_agg(json_build_object(
        'id', mp.id,
        'user_id', mp.user_id,
        'guest_name', mp.guest_name,
        'team', mp.team,
        'slot_index', mp.slot_index,
        'first_name', u.first_name,
        'last_name', u.last_name,
        'display_name', u.display_name,
        'profile_photo_url', u.profile_photo_url,
        'general_position', u.general_position
      ))
      from match_participants mp
      left join users u on u.id = mp.user_id
      where mp.match_id = v_match.id and mp.attendance_status = 'confirmed'
    ), '[]'::json),
    'goals', coalesce((
      select json_agg(json_build_object(
        'id', g.id,
        'team', g.team,
        'minute', g.minute,
        'scorer_id', g.scorer_id,
        'scorer_name', g.scorer_name,
        'created_at', g.created_at
      ) order by g.created_at)
      from goals g where g.match_id = v_match.id
    ), '[]'::json)
  );
end;
$$;

grant execute on function get_live_by_viewer_token(text) to anon, authenticated;
