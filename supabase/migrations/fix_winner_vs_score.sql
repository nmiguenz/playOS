-- ============================================================================
-- Reparación: partidos donde el resultado escrito contradice al ganador.
--
-- QUÉ PASÓ
-- Al finalizar un partido, "Resultado final" y "Ganador" eran dos campos
-- independientes. El ganador se autocompletaba contando los goles cargados en
-- vivo; si el partido se jugó sin cargar goles, quedaba en "Empate". El
-- organizador escribía el resultado real a mano (por ejemplo 11-8) pero el
-- ganador seguía en "Empate", y los puntos salían de empate para todos: +3 de
-- asistencia +1 de empate = +4 para los diez.
--
-- Peor todavía, la lista del evento mostraba `final_score` (11-8) y el detalle
-- del partido contaba las filas de goles (0-0), así que el mismo partido se veía
-- distinto en dos pantallas.
--
-- El formulario ya no lo permite: ahora el ganador sigue al resultado escrito.
-- Este script arregla lo que quedó guardado.
--
-- QUÉ HACE
-- Para cada partido finalizado cuyo `final_score` sea del tipo "N-M":
--   1. calcula el ganador que corresponde,
--   2. si no coincide con el guardado, lo corrige,
--   3. recalcula los puntos de ese partido, lo que actualiza la tabla del
--      evento y el puntaje global de cada jugador.
--
-- Es idempotente: correrlo dos veces no cambia nada la segunda vez.
--
-- LO QUE NO PUEDE ARREGLAR
-- El punto extra del goleador sale de las filas de `goals`. Si el partido se
-- jugó sin cargar los goles, no hay forma de saber quién convirtió, así que ese
-- +1 no se puede reconstruir. El resto (asistencia y resultado) sí.
-- ============================================================================

do $$
declare
  r record;
  v_a int;
  v_b int;
  v_should text;
  v_count int := 0;
begin
  for r in
    select id, final_score, winning_team, match_date
    from matches
    where status = 'finished'
      and final_score is not null
      and final_score ~ '^[[:space:]]*[0-9]+[[:space:]]*-[[:space:]]*[0-9]+[[:space:]]*$'
  loop
    v_a := btrim(split_part(r.final_score, '-', 1))::int;
    v_b := btrim(split_part(r.final_score, '-', 2))::int;
    v_should := case when v_a > v_b then 'A' when v_b > v_a then 'B' else 'draw' end;

    if r.winning_team is distinct from v_should then
      update matches set winning_team = v_should where id = r.id;
      perform recalc_points_for_match(r.id);
      v_count := v_count + 1;
      raise notice 'Partido % (%): % -> % segun el resultado %',
        r.id, r.match_date, coalesce(r.winning_team, 'sin definir'), v_should, r.final_score;
    end if;
  end loop;

  raise notice 'Partidos corregidos: %', v_count;
end;
$$;
