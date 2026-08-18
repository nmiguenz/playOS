-- ============================================================================
-- Borrar un aviso de la campana
--
-- SE OCULTA, NO SE BORRA. La tabla tiene dos índices únicos parciales
-- (notifications_once_match y notifications_once_event) que son los que evitan
-- que un mismo aviso llegue dos veces al mismo destinatario. Un `delete` real
-- libera esa marca, y los avisos que nacen del reloj —reminder_today,
-- admin_low_players, admin_unclosed— volverían a insertarse en la corrida
-- siguiente de notify_scheduled(), a la hora, porque la condición sigue siendo
-- cierta. El usuario lo leería como que el borrado no anda.
--
-- Con dismissed_at la fila sigue ahí, el índice sigue tomado, y el aviso no
-- vuelve nunca. La limpieza de verdad ya existe: el barrido a los 60 días de
-- notifications_cron.sql.
-- ============================================================================

alter table notifications add column if not exists dismissed_at timestamptz;

-- El índice que usa la campana: lo que se lee siempre es lo no descartado.
-- Reemplaza en la práctica a notifications_user_recent para esa consulta.
create index if not exists notifications_user_visible
  on notifications (user_id, created_at desc) where dismissed_at is null;

-- La policy de update ya existe (notifications.sql:68): user_id = auth.uid().
-- Lo único que cambia es qué columnas puede tocar el cliente. Sigue sin poder
-- insertar ni borrar: eso es solo de los triggers, que son security definer.
grant update (read_at, dismissed_at) on notifications to authenticated;

-- Verificación:
--   select count(*) filter (where dismissed_at is not null) as descartados,
--          count(*) as total
--   from notifications where user_id = auth.uid();
