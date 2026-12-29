-- ============================================================================
-- Recordatorios: los avisos que dependen del reloj.
--
-- Correr DESPUÉS de notifications.sql.
--
-- ANTES DE CORRER ESTO hay que habilitar pg_cron en el panel de Supabase:
--   Database → Extensions → buscar "pg_cron" → Enable.
-- Es el primer proceso programado del proyecto. Hasta ahora TODO lo que
-- dependía del reloj se calculaba recién cuando alguien abría la pantalla: el
-- aviso de "faltan jugadores" solo aparecía si el organizador entraba al
-- partido en la media hora justa. Si no entraba, nadie se enteraba.
--
-- La función es idempotente: los índices únicos de notifications hacen que
-- correrla dos veces no genere un segundo recordatorio. Por eso se puede
-- ejecutar a mano para probar sin ensuciar nada.
--
-- voting_reminders.sql redefine notify_scheduled(): si se corre este, hay que
-- volver a correr aquel, o el recordatorio de votación sale 6 h antes.
--
-- OJO SI SE VUELVE A CORRER ESTE ARCHIVO: el `create or replace function` de
-- abajo BORRA los `set` que le puso timezone.sql:42. Sin la zona horaria, el
-- "hoy jugás" vuelve a salir la noche anterior, porque la base arranca en UTC y
-- acá son UTC−3 (ver D-033). Después de correr esto hay que volver a correr:
--
--   alter function notify_scheduled() set timezone to 'America/Argentina/Buenos_Aires';
-- ============================================================================

create or replace function notify_scheduled()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  -- ── Hoy jugás ─────────────────────────────────────────────────────────────
  -- A los confirmados, la mañana del partido.
  for r in
    select id from matches
    where status in ('created', 'full')
      and match_date = current_date
  loop
    perform notify_users(match_user_ids(r.id, array['confirmed']), 'reminder_today', r.id);
  end loop;

  -- ── Cierra el plazo y no respondiste ──────────────────────────────────────
  -- Dentro de las 3 h previas al cierre de confirmación. Pasado el cierre ya no
  -- sirve de nada avisar.
  for r in
    select m.id,
           (m.match_date::text || ' ' || m.start_time::text)::timestamp
             - (coalesce(m.confirm_cutoff_hours, 6) || ' hours')::interval as cutoff
    from matches m
    where m.status in ('created', 'full')
      and m.match_date >= current_date
  loop
    if r.cutoff between localtimestamp and localtimestamp + interval '3 hours' then
      perform notify_users(match_user_ids(r.id, array['invited']), 'reminder_cutoff', r.id);
    end if;
  end loop;

  -- ── Última chance de valorar ──────────────────────────────────────────────
  -- Dentro de las 6 h finales de la ventana, y solo a los que todavía no votaron.
  for r in
    select m.id,
           m.finished_at + (coalesce(m.voting_window_hours, 24) || ' hours')::interval as closes
    from matches m
    where m.status = 'finished' and m.finished_at is not null
  loop
    if r.closes between now() and now() + interval '6 hours' then
      perform notify_users((
        select coalesce(array_agg(mp.user_id), '{}')
        from match_participants mp
        where mp.match_id = r.id
          and mp.attendance_status = 'confirmed'
          and mp.user_id is not null
          and not exists (
            select 1 from player_ratings pr
            where pr.match_id = r.id and pr.rater_id = mp.user_id)
      ), 'reminder_voting', r.id);
    end if;
  end loop;

  -- ── [admin] Faltan jugadores ──────────────────────────────────────────────
  -- Entre 24 h y 3 h antes: con tiempo de conseguir a alguien. Es el aviso que
  -- antes dependía de que el organizador abriera la pantalla.
  for r in
    select m.id,
           coalesce(m.min_players, ceil(m.total_slots * 0.8)) as required,
           (select count(*) from match_participants mp
             where mp.match_id = m.id and mp.attendance_status = 'confirmed') as confirmed
    from matches m
    where m.status in ('created', 'full')
      and (m.match_date::text || ' ' || m.start_time::text)::timestamp
            between localtimestamp + interval '3 hours' and localtimestamp + interval '24 hours'
  loop
    if r.confirmed < r.required then
      perform notify_users(match_admin_ids(r.id), 'admin_low_players', r.id, null,
        jsonb_build_object('missing', r.required - r.confirmed));
    end if;
  end loop;

  -- ── [admin] Quedó sin cerrar ──────────────────────────────────────────────
  -- Al día siguiente: el partido pasó y sigue abierto.
  for r in
    select id from matches
    where status in ('created', 'full')
      and match_date < current_date
      and match_date >= current_date - interval '14 days'
  loop
    perform notify_users(match_admin_ids(r.id), 'admin_unclosed', r.id);
  end loop;

  -- ── Limpieza ──────────────────────────────────────────────────────────────
  -- Un aviso de hace dos meses no le sirve a nadie, y los índices únicos evitan
  -- que borrarlo genere un duplicado más adelante solo si el hecho vuelve a
  -- pasar, que es exactamente lo que se quiere.
  delete from notifications where created_at < now() - interval '60 days';
end;
$$;

-- Cada hora en punto. Es la granularidad que necesitan estos avisos: nada acá
-- es urgente al minuto, y correrlo más seguido solo multiplica el trabajo.
select cron.schedule(
  'playos-notify-scheduled',
  '0 * * * *',
  $$select notify_scheduled();$$
);

-- Para desprogramarlo:
--   select cron.unschedule('playos-notify-scheduled');
-- Para probarlo a mano (es idempotente, no ensucia):
--   select notify_scheduled();
