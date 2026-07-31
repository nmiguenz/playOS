-- ============================================================================
-- Parámetros del partido, configurables desde el formulario.
--
-- Hasta ahora estaban fijos en el código: el mínimo de jugadores era el 80% de
-- los cupos, la cancelación tardía 12 h, la ventana de votación 24 h y el
-- quórum para revelar la figura 50%.
--
-- Van en las dos tablas, siguiendo el precedente de confirm_cutoff_hours: el
-- evento define el valor por defecto y el partido lo hereda al crearse, con el
-- admin pudiendo cambiarlo para ese partido puntual.
--
-- OJO: los VALORES de los puntos no se tocan. Siguen siendo los de la app, y
-- eso es lo que mantiene comparable users.global_points, que suma todos los
-- eventos de un jugador.
-- ============================================================================

-- ---- Parámetros del partido ------------------------------------------------
-- null = "el 80% de los cupos", que es la regla que venía por defecto.
alter table matches add column if not exists min_players int;
alter table matches add column if not exists late_cancel_hours int not null default 12;
alter table matches add column if not exists voting_window_hours int not null default 24;
alter table matches add column if not exists mvp_quorum_pct int not null default 50;

-- ---- Los mismos en el evento, como valores por defecto ---------------------
alter table events add column if not exists default_duration_minutes int;
alter table events add column if not exists default_total_slots int;
alter table events add column if not exists min_players int;
alter table events add column if not exists late_cancel_hours int not null default 12;
alter table events add column if not exists voting_window_hours int not null default 24;
alter table events add column if not exists mvp_quorum_pct int not null default 50;

-- ============================================================================
-- La ventana de votación y el quórum de la figura salen ahora de la fila del
-- partido, en vez de estar escritos en la función.
--
-- Es la MISMA fórmula de puntos: 3 por jugar, +2 ganar, +1 empatar, +1 goleador,
-- +1 figura, -3 ausente, -2 cancelar tarde. Solo cambia de dónde salen las dos
-- constantes de la votación.
-- ============================================================================
create or replace function match_player_points(p_match_id uuid, p_user_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match matches;
  v_part match_participants;
  v_pts int := 0;
  v_my_goals int;
  v_max_goals int;
  v_my_avg numeric;
  v_max_avg numeric;
  v_cutoff timestamptz;
  v_eligible int;
  v_voters int;
  v_window int;
  v_quorum numeric;
begin
  select * into v_match from matches where id = p_match_id;
  if v_match.id is null or v_match.status <> 'finished' then return 0; end if;

  select * into v_part from match_participants
    where match_id = p_match_id and user_id = p_user_id;
  if v_part.user_id is null then return 0; end if;
  if v_part.data_removed then return 0; end if;

  if v_part.attendance_status = 'confirmed' then
    v_pts := 3; -- jugar

    if v_match.winning_team is not null and v_part.team is not null then
      if v_match.winning_team = 'draw' then v_pts := v_pts + 1;
      elsif v_match.winning_team = v_part.team then v_pts := v_pts + 2;
      end if;
    end if;

    -- Goleador del partido (empates incluidos)
    select count(*) into v_my_goals from goals
      where match_id = p_match_id and scorer_id = p_user_id;
    if v_my_goals > 0 then
      select max(c) into v_max_goals from (
        select count(*) c from goals
          where match_id = p_match_id and scorer_id is not null
          group by scorer_id) t;
      if v_my_goals = v_max_goals then v_pts := v_pts + 1; end if;
    end if;

    -- Figura: dentro de la ventana de votación del partido y solo si votó más
    -- del quórum de los habilitados.
    v_window := coalesce(v_match.voting_window_hours, 24);
    v_quorum := coalesce(v_match.mvp_quorum_pct, 50)::numeric / 100;

    v_cutoff := case when v_match.finished_at is not null
      then v_match.finished_at + (v_window || ' hours')::interval else null end;

    select count(*) into v_eligible from match_participants
      where match_id = p_match_id and attendance_status = 'confirmed' and user_id is not null;
    select count(distinct rater_id) into v_voters from player_ratings
      where match_id = p_match_id and (v_cutoff is null or created_at <= v_cutoff);

    if v_eligible > 0 and v_voters::numeric / v_eligible > v_quorum then
      select round(avg(rating), 3) into v_my_avg from player_ratings
        where match_id = p_match_id and rated_user_id = p_user_id
          and (v_cutoff is null or created_at <= v_cutoff);
      if v_my_avg is not null then
        select max(a) into v_max_avg from (
          select round(avg(rating), 3) a from player_ratings
            where match_id = p_match_id and (v_cutoff is null or created_at <= v_cutoff)
            group by rated_user_id) t;
        if v_my_avg = v_max_avg then v_pts := v_pts + 1; end if;
      end if;
    end if;

  elsif v_part.attendance_status = 'absent' then
    v_pts := -3;
  elsif v_part.attendance_status = 'declined' and v_part.late_cancel then
    v_pts := -2;
  end if;

  return v_pts;
end;
$$;

grant execute on function match_player_points(uuid, uuid) to anon, authenticated;
