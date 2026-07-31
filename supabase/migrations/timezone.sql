-- ============================================================================
-- Zona horaria: la base pensaba que era tres horas más tarde.
--
-- QUÉ PASABA
-- Supabase arranca en UTC. `match_date` y `start_time`, en cambio, se guardan
-- como hora de PARED de donde se juega. Todo lo que comparaba una contra otra
-- salía corrido tres horas hacia adelante:
--
--   * recompute_invitations daba por pasado el cierre de confirmación 3 h antes.
--     En un partido de 21:00 con plazo de 6 h el corte debía ser a las 15:00 y
--     caía a las 12:00, así que la lista de espera convergía antes de tiempo.
--   * veedor_start_match dejaba arrancar el partido 3 h antes de los 15 minutos
--     de gracia.
--   * notify_scheduled habría mandado el "hoy jugás" la noche anterior.
--
-- Del lado del cliente pasaba lo mismo por otro camino: `toISOString()` devuelve
-- la fecha UTC, así que a partir de las 21:00 el "hoy" se pasaba al día
-- siguiente y un partido de esta noche a las 22:00 aparecía como "¿Se jugó?"
-- una hora antes de jugarse. Eso se arregló con `isoDate()` en
-- src/utils/formatters.ts — las dos mitades van juntas.
--
-- QUÉ HACE
-- 1. Pone la zona horaria de la base.
-- 2. La fija ADEMÁS en las tres funciones que comparan contra hora de pared, así
--    siguen siendo correctas aunque el ajuste de la base se pierda en un restore
--    o en una migración de proyecto. Es una línea por función y evita toda una
--    clase de "se rompió y no sabemos por qué".
--
-- Lo que NO hace falta tocar: todo lo que usa `now()` para llenar un timestamptz
-- (started_at, finished_at, read_at, teams_confirmed_at). Esos son instantes
-- absolutos y no dependen de ninguna zona.
-- ============================================================================

alter database postgres set timezone to 'America/Argentina/Buenos_Aires';

-- Ojo: el ALTER DATABASE toma efecto en conexiones NUEVAS. Hay que reiniciar el
-- proyecto (Settings → Restart project) o esperar a que se reciclen las
-- conexiones del pooler.

alter function recompute_invitations(uuid) set timezone to 'America/Argentina/Buenos_Aires';
alter function veedor_start_match(text)   set timezone to 'America/Argentina/Buenos_Aires';
alter function notify_scheduled()         set timezone to 'America/Argentina/Buenos_Aires';

-- Verificación:
--   show timezone;                        -- America/Argentina/Buenos_Aires
--   select now(), localtimestamp, current_date;   -- now() termina en -03
