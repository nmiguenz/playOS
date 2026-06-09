-- ============================================================================
-- Sistema de puntos (orientado a asistencia/compromiso).
-- Por cada partido finalizado, aporte de cada jugador:
--   Si jugó (attendance_status = 'confirmed'):
--     +3 jugar · resultado (+2 ganar / +1 empate / 0 perder)
--     +1 goleador (más goles del partido; empate de goles => todos +1, requiere >=1)
--     +1 MVP (mayor promedio en player_ratings; desempate por cantidad de votos)
--   Penalizaciones:
--     -3 no presentarse (attendance_status = 'absent')
--     -2 cancelar < 12 h (flag late_cancel, seteado desde el front)
-- event_members.points = suma sobre partidos finished del evento.
-- users.global_points   = suma sobre todos los partidos finished que jugó.
-- El cálculo es un RECÁLCULO determinístico e idempotente (tolera que los
-- ratings lleguen después; un trigger lo re-ejecuta cuando cambian).
-- Correr este script completo en el SQL editor de Supabase.
-- ============================================================================

alter table match_participants add column if not exists late_cancel boolean not null default false;
alter table match_participants add column if not exists data_removed boolean not null default false;
alter table users add column if not exists global_points int not null default 0;
alter table matches add column if not exists finished_at timestamptz;

-- ----------------------------------------------------------------------------
-- Aporte de un jugador en un partido (0 si el partido no está finalizado)
-- ----------------------------------------------------------------------------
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
begin
  select * into v_match from matches where id = p_match_id;
  if v_match.id is null or v_match.status <> 'finished' then return 0; end if;

  select * into v_part from match_participants
    where match_id = p_match_id and user_id = p_user_id;
  if v_part.user_id is null then return 0; end if;
  -- El dueño quitó sus datos de este partido: no suma ni resta puntos.
  if v_part.data_removed then return 0; end if;

  if v_part.attendance_status = 'confirmed' then
    v_pts := 3; -- jugar

    -- Resultado
    if v_match.winning_team is not null and v_part.team is not null then
      if v_match.winning_team = 'draw' then v_pts := v_pts + 1;
      elsif v_match.winning_team = v_part.team then v_pts := v_pts + 2;
      end if;
    end if;

    -- Goleador (máximo del partido; empate => todos +1)
    select count(*) into v_my_goals from goals
      where match_id = p_match_id and scorer_id = p_user_id;
    if v_my_goals > 0 then
      select max(c) into v_max_goals from (
        select count(*) c from goals
          where match_id = p_match_id and scorer_id is not null
          group by scorer_id
      ) t;
      if v_my_goals = v_max_goals then v_pts := v_pts + 1; end if;
    end if;

    -- MVP: solo cuenta lo votado dentro de la ventana (24 h desde finished_at) y
    -- solo se asigna si votó > 50% de los habilitados. Empate de promedio => todos.
    v_cutoff := case when v_match.finished_at is not null
      then v_match.finished_at + interval '24 hours' else null end;

    select count(*) into v_eligible from match_participants
      where match_id = p_match_id and attendance_status = 'confirmed' and user_id is not null;

    select count(distinct rater_id) into v_voters from player_ratings
      where match_id = p_match_id and (v_cutoff is null or created_at <= v_cutoff);

    if v_eligible > 0 and v_voters::numeric / v_eligible > 0.5 then
      select round(avg(rating), 3) into v_my_avg from player_ratings
        where match_id = p_match_id and rated_user_id = p_user_id
          and (v_cutoff is null or created_at <= v_cutoff);
      if v_my_avg is not null then
        select max(a) into v_max_avg from (
          select round(avg(rating), 3) a from player_ratings
            where match_id = p_match_id and (v_cutoff is null or created_at <= v_cutoff)
            group by rated_user_id
        ) t;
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

-- ----------------------------------------------------------------------------
-- Recálculo de puntos de un evento
-- ----------------------------------------------------------------------------
create or replace function recalc_event_points(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update event_members em set points = coalesce((
    select sum(match_player_points(m.id, em.user_id))
    from matches m
    where m.event_id = p_event_id and m.status = 'finished'
  ), 0)
  where em.event_id = p_event_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- Recálculo de puntos globales de un usuario (todos sus partidos finished)
-- ----------------------------------------------------------------------------
create or replace function recalc_user_global_points(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update users u set global_points = coalesce((
    select sum(match_player_points(mp.match_id, p_user_id))
    from match_participants mp
    join matches m on m.id = mp.match_id
    where mp.user_id = p_user_id and m.status = 'finished'
  ), 0)
  where u.id = p_user_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- Orquestador: recalcula evento (si tiene) + global de cada participante
-- ----------------------------------------------------------------------------
create or replace function recalc_points_for_match(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event uuid;
  r record;
begin
  select event_id into v_event from matches where id = p_match_id;
  if v_event is not null then perform recalc_event_points(v_event); end if;

  for r in
    select distinct user_id from match_participants
      where match_id = p_match_id and user_id is not null
  loop
    perform recalc_user_global_points(r.user_id);
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- Trigger: los ratings llegan después del partido; recalcular al cambiar
-- ----------------------------------------------------------------------------
create or replace function trg_ratings_recalc_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform recalc_points_for_match(coalesce(new.match_id, old.match_id));
  return null;
end;
$$;

drop trigger if exists ratings_recalc_points on player_ratings;
create trigger ratings_recalc_points
after insert or update or delete on player_ratings
for each row execute function trg_ratings_recalc_points();

-- Permisos (recalc_points_for_match lo usa el veedor anónimo al finalizar)
grant execute on function recalc_points_for_match(uuid) to anon, authenticated;
grant execute on function recalc_event_points(uuid) to anon, authenticated;
grant execute on function recalc_user_global_points(uuid) to anon, authenticated;
grant execute on function match_player_points(uuid, uuid) to anon, authenticated;

-- ============================================================================
-- (Opcional) Backfill de partidos ya finalizados — correr una vez:
--   do $$ declare e record; u record; begin
--     for e in select id from events loop perform recalc_event_points(e.id); end loop;
--     for u in select id from users loop perform recalc_user_global_points(u.id); end loop;
--   end $$;
-- ============================================================================
