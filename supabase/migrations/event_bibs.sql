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
