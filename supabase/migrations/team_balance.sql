-- ============================================================================
-- Confirmación de equipos.
--
-- Mientras `teams_confirmed_at` es NULL, la formación que ven los confirmados
-- es una PREVIA calculada en el cliente (determinista, no persistida) que se
-- reacomoda sola a medida que confirman jugadores. Cuando un admin la confirma,
-- se persiste en match_participants.team/slot_index y a partir de ahí solo los
-- admins pueden modificarla.
--
-- No hacen falta policies nuevas: matches_update y mp_update de
-- rls_policies.sql ya autorizan por is_match_admin().
-- ============================================================================

alter table matches add column if not exists teams_confirmed_at timestamptz;
alter table matches add column if not exists teams_confirmed_by uuid references users(id);

-- Partidos viejos que ya tenían equipos armados se consideran confirmados, así
-- no se les pisa la formación con la previa al abrir la app.
update matches m
   set teams_confirmed_at = coalesce(m.finished_at, m.created_at)
 where m.teams_confirmed_at is null
   and exists (
     select 1 from match_participants mp
     where mp.match_id = m.id and mp.team is not null and mp.slot_index is not null
   );
