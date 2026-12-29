-- ============================================================================
-- Que voten: un aviso al terminar, otro a las 12 h y el último una hora antes de
-- que cierre la votación. Los dos recordatorios, solo a quien no votó.
--
-- Correr DESPUÉS de notifications_cron.sql, notifications_v2.sql, timezone.sql y
-- push_delivery.sql, y DESPUÉS de deployar el frontend: el service worker viejo
-- no conoce `voting_halfway` y no sabría qué texto mostrar.
--
-- Usa lo que ya hay: el insert en notifications dispara el push (push.sql) y
-- pg_cron mira el reloj. Se puede volver a correr. No manda nada de partidos
-- cuya votación ya cerró.
-- ============================================================================

begin;

-- El aviso nuevo también sale una sola vez por persona y partido.
drop index if exists notifications_once_match;
create unique index notifications_once_match
  on notifications (user_id, kind, match_id)
  where match_id is not null and kind in (
    'match_invited', 'promoted_from_waitlist', 'moved_to_waitlist',
    'teams_confirmed', 'match_cancelled', 'match_finished', 'you_are_mvp',
    'match_full', 'match_started',
    'reminder_today', 'reminder_cutoff', 'reminder_voting', 'voting_halfway',
    'admin_low_players', 'admin_unclosed'
  );

-- ----------------------------------------------------------------------------
-- Al terminar
--
-- trg_notify_match ya manda `match_finished` a los que jugaron, y su texto ahora
-- invita a votar. Pero nunca le avisa al que causó el cambio, y el que finaliza
-- casi siempre jugó: también tiene que votar. Este trigger lo suma; a los demás
-- no les llega dos veces porque el índice de arriba descarta el repetido.
-- ----------------------------------------------------------------------------
create or replace function trg_notify_finisher()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform notify_users(
    match_user_ids(new.id, array['confirmed']), 'match_finished', new.id, null, '{}', true);
  return null;
end;
$$;

drop trigger if exists notify_match_finisher on matches;
create trigger notify_match_finisher
after update of status on matches
for each row
when (old.status is distinct from new.status and new.status = 'finished')
execute function trg_notify_finisher();

-- ----------------------------------------------------------------------------
-- Los dos recordatorios
-- ----------------------------------------------------------------------------
create or replace function notify_voting()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_kind text;
  v_players uuid[];
begin
  for r in
    select id, finished_at,
           finished_at + make_interval(hours => coalesce(voting_window_hours, 24)) as closes
    from matches
    where status = 'finished' and finished_at is not null
      and finished_at + make_interval(hours => coalesce(voting_window_hours, 24)) > now()
  loop
    if r.closes <= now() + interval '1 hour' then
      v_kind := 'reminder_voting';
    -- Con una ventana corta las 12 h caen pegadas al último aviso: va solo ese.
    elsif now() >= r.finished_at + interval '12 hours'
      and r.closes > now() + interval '3 hours' then
      v_kind := 'voting_halfway';
    else
      continue;
    end if;

    v_players := match_user_ids(r.id, array['confirmed']);
    -- Con una sola persona registrada no hay a quién valorar.
    if cardinality(v_players) < 2 then continue; end if;

    perform notify_users(array(
      select u from unnest(v_players) u
      where not exists (
        select 1 from player_ratings pr where pr.match_id = r.id and pr.rater_id = u)
    ), v_kind, r.id, null, jsonb_build_object('closes_at', r.closes));
  end loop;
end;
$$;
revoke execute on function notify_voting() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- notify_scheduled() pierde su recordatorio de votación, que salía 6 h antes. Si
-- quedara, le ganaría de mano al de 1 h: es el mismo aviso y sale una sola vez.
-- El resto es igual a notifications_cron.sql. La zona horaria va adentro para
-- que redefinirla no la borre (ver timezone.sql).
-- ----------------------------------------------------------------------------
create or replace function notify_scheduled()
returns void
language plpgsql
security definer
set search_path = public
set timezone to 'America/Argentina/Buenos_Aires'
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

commit;

-- Cada 15 minutos y no cada hora: con el cron horario, "una hora antes" podía
-- ser un minuto antes. Volver a correrlo reemplaza el trabajo, no lo duplica.
select cron.schedule(
  'playos-notify-voting',
  '*/15 * * * *',
  $$select notify_voting();$$
);

-- Para desprogramarlo:
--   select cron.unschedule('playos-notify-voting');
