-- ============================================================================
-- Modo Veedor: enlace público para que alguien (con o sin cuenta) registre el
-- partido en vivo (iniciar + cargar goles). El token actúa como capacidad: las
-- funciones son SECURITY DEFINER y validan el token, así no hace falta abrir RLS
-- a anon. Correr este script completo en el SQL editor de Supabase.
-- ============================================================================

-- Token dedicado del veedor (distinto del invite_token de jugadores)
alter table matches add column if not exists viewer_token text unique;

-- ----------------------------------------------------------------------------
-- Lectura del estado en vivo por token (partido + confirmados + goles)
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
        'id', g.id, 'team', g.team, 'minute', g.minute,
        'scorer_id', g.scorer_id, 'scorer_name', g.scorer_name, 'created_at', g.created_at
      ) order by g.created_at)
      from goals g where g.match_id = v_match.id
    ), '[]'::json)
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Iniciar el partido (solo desde 15 min antes de la hora fijada)
-- ----------------------------------------------------------------------------
create or replace function veedor_start_match(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match matches;
  v_start timestamp;
begin
  select * into v_match from matches where viewer_token = p_token;
  if v_match.id is null then raise exception 'Token inválido'; end if;
  if v_match.status not in ('created', 'full') then
    raise exception 'El partido no se puede iniciar';
  end if;
  v_start := (v_match.match_date::text || ' ' || v_match.start_time::text)::timestamp;
  if localtimestamp < v_start - interval '15 minutes' then
    raise exception 'El partido solo se puede iniciar desde 15 minutos antes de la hora fijada';
  end if;
  update matches set status = 'in_progress', started_at = now() where id = v_match.id;
end;
$$;

-- ----------------------------------------------------------------------------
-- Registrar un gol
-- ----------------------------------------------------------------------------
create or replace function veedor_score_goal(
  p_token text,
  p_team text,
  p_minute int,
  p_scorer_id uuid,
  p_scorer_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match matches;
  v_id uuid;
begin
  select * into v_match from matches where viewer_token = p_token;
  if v_match.id is null then raise exception 'Token inválido'; end if;
  if v_match.status <> 'in_progress' then raise exception 'El partido no está en juego'; end if;
  if p_team not in ('A', 'B') then raise exception 'Equipo inválido'; end if;

  insert into goals (match_id, team, minute, scorer_id, scorer_name)
  values (v_match.id, p_team, p_minute, p_scorer_id, p_scorer_name)
  returning id into v_id;
  return v_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- Deshacer el último gol (corrección)
-- ----------------------------------------------------------------------------
create or replace function veedor_undo_last_goal(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match matches;
  v_goal_id uuid;
begin
  select * into v_match from matches where viewer_token = p_token;
  if v_match.id is null then raise exception 'Token inválido'; end if;
  select id into v_goal_id from goals where match_id = v_match.id order by created_at desc limit 1;
  if v_goal_id is not null then delete from goals where id = v_goal_id; end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- Finalizar el partido (calcula resultado y ganador desde los goles)
-- ----------------------------------------------------------------------------
create or replace function veedor_finish_match(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match matches;
  v_a int;
  v_b int;
  v_winner text;
begin
  select * into v_match from matches where viewer_token = p_token;
  if v_match.id is null then raise exception 'Token inválido'; end if;
  if v_match.status <> 'in_progress' then raise exception 'El partido no está en juego'; end if;

  select count(*) filter (where team = 'A'), count(*) filter (where team = 'B')
    into v_a, v_b from goals where match_id = v_match.id;

  if v_a > v_b then v_winner := 'A';
  elsif v_b > v_a then v_winner := 'B';
  else v_winner := 'draw';
  end if;

  update matches
    set status = 'finished',
        winning_team = v_winner,
        final_score = v_a || '-' || v_b,
        finished_at = now(),
        duration_played_seconds = case
          when started_at is not null then extract(epoch from (now() - started_at))::int
          else duration_played_seconds end
    where id = v_match.id;

  perform recalc_points_for_match(v_match.id);
end;
$$;

-- Permisos: el veedor puede ser anónimo (sin cuenta)
grant execute on function get_live_by_viewer_token(text) to anon, authenticated;
grant execute on function veedor_start_match(text) to anon, authenticated;
grant execute on function veedor_score_goal(text, text, int, uuid, text) to anon, authenticated;
grant execute on function veedor_undo_last_goal(text) to anon, authenticated;
grant execute on function veedor_finish_match(text) to anon, authenticated;

-- ============================================================================
-- (Opcional) Acelerar la búsqueda cache-first de lugares en `places`
-- ============================================================================
create extension if not exists pg_trgm;
create index if not exists idx_places_name_trgm on places using gin (name gin_trgm_ops);
create index if not exists idx_places_address_trgm on places using gin (address gin_trgm_ops);
