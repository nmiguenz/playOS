-- ============================================================================
-- Que deshacer un gol se vea en las otras pantallas.
--
-- QUÉ PASABA
-- Los canales de realtime de goles filtran por partido (`match_id=eq...`).
-- En un DELETE, Postgres manda al WAL solo la CLAVE PRIMARIA de la fila
-- borrada, no sus columnas: con eso, Realtime no puede evaluar un filtro sobre
-- `match_id` y directamente descarta el evento.
--
-- Resultado: cargar un gol llegaba a todos, pero borrarlo no llegaba a nadie.
-- El que lo deshacía veía el cambio porque su pantalla recarga sola; los demás
-- —la Home, la lista del evento, otro mirando el partido en vivo— se quedaban
-- con el gol de más hasta recargar.
--
-- REPLICA IDENTITY FULL hace que el WAL lleve la fila vieja completa, así el
-- filtro se puede evaluar y el DELETE llega igual que el INSERT.
--
-- El costo es algo más de WAL por borrado. En una tabla de seis columnas donde
-- los borrados son la excepción (deshacer un gol mal cargado), no se nota.
-- ============================================================================

alter table goals replica identity full;

-- Verificación: 'f' = full, 'd' = default (solo la clave primaria).
--   select relreplident from pg_class where relname = 'goals';
