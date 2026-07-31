-- ============================================================================
-- Avisos (notificaciones).
--
-- QUÉ ES Y QUÉ NO ES
-- Acá viven solo los AVISOS: hechos que pasaron y quedan como historial, con
-- estado de leído. Las ALERTAS ("te falta responder", "podés valorar") NO se
-- guardan: se derivan del estado real en el cliente (usePendingActions). Si se
-- guardaran, cada camino que cambia ese estado tendría que acordarse de
-- resolver la fila, y alcanza con que uno se olvide para que la campana mienta.
--
-- EL TEXTO NO SE GUARDA. Se guarda `kind` más los ids, y el cliente arma la
-- frase (src/utils/notificationCopy.ts). Así cambiar una redacción es un deploy
-- y no una migración. En `data` van solo los datos que después no se pueden
-- reconstruir: el horario viejo de un partido que se movió, el nombre del que
-- se bajó.
--
-- POR QUÉ EN LA BASE Y NO EN EL CLIENTE
-- Porque el cambio que hay que avisar muchas veces no lo hace la pantalla:
-- recompute_invitations mueve gente de la espera, el veedor anónimo finaliza el
-- partido, un admin edita desde otro lado. Un trigger los cubre a todos.
-- ============================================================================

create table if not exists notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users(id) on delete cascade,
  kind       text not null,
  match_id   uuid references matches(id) on delete cascade,
  event_id   uuid references events(id) on delete cascade,
  data       jsonb not null default '{}',
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_recent
  on notifications (user_id, created_at desc);
create index if not exists notifications_user_unread
  on notifications (user_id) where read_at is null;

-- Los avisos que tienen que salir UNA sola vez por partido. El insert usa
-- `on conflict do nothing`, así que un trigger que vuelve a dispararse —o el
-- cron corriendo dos veces— no genera un duplicado.
-- `match_moved` queda afuera a propósito: un partido se puede mover dos veces.
create unique index if not exists notifications_once_match
  on notifications (user_id, kind, match_id)
  where match_id is not null and kind in (
    'match_invited', 'promoted_from_waitlist', 'moved_to_waitlist',
    'teams_confirmed', 'match_cancelled', 'match_finished', 'you_are_mvp',
    'reminder_today', 'reminder_cutoff', 'reminder_voting',
    'admin_low_players', 'admin_unclosed'
  );

create unique index if not exists notifications_once_event
  on notifications (user_id, kind, event_id)
  where event_id is not null and match_id is null and kind in (
    'event_invited', 'made_admin', 'event_finished'
  );

-- ----------------------------------------------------------------------------
-- RLS: la primera política de verdad por usuario del esquema. El resto de las
-- tablas tiene `select using (true)`; los avisos de uno no son de todos.
-- ----------------------------------------------------------------------------
alter table notifications enable row level security;

drop policy if exists notifications_select on notifications;
drop policy if exists notifications_update on notifications;
create policy notifications_select on notifications
  for select to authenticated using (user_id = auth.uid());
create policy notifications_update on notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Nadie inserta ni borra desde el cliente: solo escriben los triggers, que son
-- `security definer`. Y del propio aviso solo se puede tocar `read_at`.
revoke all on notifications from authenticated;
grant select on notifications to authenticated;
grant update (read_at) on notifications to authenticated;

-- Realtime viene apagado en las tablas nuevas. Sin esto la campana anda, pero
-- solo al recargar, y se ve como que "a veces no llega".
do $$
begin
  alter publication supabase_realtime add table notifications;
exception when duplicate_object then null;
end $$;

-- ============================================================================
-- Helpers
-- ============================================================================

-- Inserta un aviso por destinatario. Nunca se avisa al que causó el cambio:
-- el admin que confirma los equipos no necesita que le digan que los confirmó.
-- Desde el cron auth.uid() es null y no excluye a nadie, que es lo que se busca.
create or replace function notify_users(
  p_user_ids uuid[],
  p_kind     text,
  p_match_id uuid  default null,
  p_event_id uuid  default null,
  p_data     jsonb default '{}'
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into notifications (user_id, kind, match_id, event_id, data)
  select u, p_kind, p_match_id, p_event_id, coalesce(p_data, '{}')
  from unnest(coalesce(p_user_ids, '{}')) u
  where u is not null and u is distinct from auth.uid()
  on conflict do nothing;
$$;

-- Los que juegan (o esperan) un partido, por estado de asistencia.
create or replace function match_user_ids(p_match_id uuid, p_statuses text[])
returns uuid[]
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(array_agg(distinct user_id), '{}')
  from match_participants
  where match_id = p_match_id
    and user_id is not null
    -- El ::text tolera que la columna sea un enum: el esquema base no está en
    -- el repo, así que no se puede dar por sentado que sea texto.
    and attendance_status::text = any(p_statuses);
$$;

-- Quiénes mandan en un partido: el que lo creó más los admin del evento.
-- Misma definición que is_match_admin(), pero devolviendo la lista.
create or replace function match_admin_ids(p_match_id uuid)
returns uuid[]
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(array_agg(distinct x), '{}') from (
    select m.created_by as x from matches m
      where m.id = p_match_id and m.created_by is not null
    union
    select em.user_id from matches m
      join event_members em on em.event_id = m.event_id
      where m.id = p_match_id and em.role = 'admin' and em.status = 'active'
  ) t;
$$;

-- Cómo se llama alguien, para los avisos que nombran a un tercero.
create or replace function display_name_of(p_user_id uuid)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(nullif(display_name, ''), first_name, username, 'Alguien')
  from users where id = p_user_id;
$$;

-- ============================================================================
-- Triggers: match_participants
-- Es la tabla donde la acción de uno cambia el estado de otro, así que es la
-- que más avisos genera.
-- ============================================================================
create or replace function trg_notify_participant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if new.user_id is null then return null; end if;   -- invitado sin cuenta
  select status into v_status from matches where id = new.match_id;
  if v_status is null or v_status not in ('created', 'full') then return null; end if;

  if tg_op = 'INSERT' then
    perform notify_users(array[new.user_id], 'match_invited', new.match_id);
    return null;
  end if;

  if old.attendance_status is not distinct from new.attendance_status then
    return null;
  end if;

  -- Se liberó un lugar: el de mayor prioridad que esperaba ya está adentro.
  -- Este es el caso que justifica que el aviso viva en la base: lo dispara
  -- recompute_invitations, no una pantalla.
  if old.attendance_status = 'waitlist'
     and new.attendance_status in ('invited', 'confirmed') then
    perform notify_users(array[new.user_id], 'promoted_from_waitlist', new.match_id);

  elsif old.attendance_status in ('invited', 'confirmed')
     and new.attendance_status = 'waitlist' then
    perform notify_users(array[new.user_id], 'moved_to_waitlist', new.match_id);

  -- Alguien se bajó: lo tienen que saber los que arman el partido.
  elsif old.attendance_status in ('invited', 'confirmed')
     and new.attendance_status = 'declined' then
    perform notify_users(
      match_admin_ids(new.match_id), 'admin_player_dropped', new.match_id, null,
      jsonb_build_object('name', display_name_of(new.user_id))
    );
  end if;

  return null;
end;
$$;

drop trigger if exists notify_participant on match_participants;
create trigger notify_participant
after insert or update of attendance_status on match_participants
for each row execute function trg_notify_participant();

-- ============================================================================
-- Triggers: matches
-- ============================================================================
create or replace function trg_notify_match()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Ya están los equipos
  if old.teams_confirmed_at is null and new.teams_confirmed_at is not null then
    perform notify_users(
      match_user_ids(new.id, array['confirmed']), 'teams_confirmed', new.id);
  end if;

  if old.status is distinct from new.status then
    if new.status = 'cancelled' then
      perform notify_users(
        match_user_ids(new.id, array['invited', 'confirmed', 'waitlist']),
        'match_cancelled', new.id);

    -- Cerró: cada uno tiene puntos nuevos. El número NO se guarda; el panel lo
    -- pide en vivo con my_match_points(), así no puede quedar desfasado del que
    -- muestra la tabla del partido cuando después llegan los votos.
    elsif new.status = 'finished' then
      perform notify_users(
        match_user_ids(new.id, array['confirmed']), 'match_finished', new.id);
    end if;
  end if;

  -- Cambió cuándo o dónde. Guarda lo anterior porque, una vez pisado, no hay
  -- forma de reconstruirlo. No es "una sola vez": un partido se puede mover dos.
  if new.status in ('created', 'full') and (
       old.match_date  is distinct from new.match_date
    or old.start_time  is distinct from new.start_time
    or old.location_name is distinct from new.location_name
  ) then
    perform notify_users(
      match_user_ids(new.id, array['invited', 'confirmed', 'waitlist']),
      'match_moved', new.id, null,
      jsonb_build_object(
        'from_date',  old.match_date,
        'from_time',  old.start_time,
        'from_place', old.location_name)
    );
  end if;

  return null;
end;
$$;

drop trigger if exists notify_match on matches;
create trigger notify_match
after update on matches
for each row execute function trg_notify_match();

-- ============================================================================
-- Triggers: event_members y events
-- ============================================================================
create or replace function trg_notify_event_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'invited' then
      perform notify_users(array[new.user_id], 'event_invited', null, new.event_id);
    end if;
    return null;
  end if;

  if old.role is distinct from new.role and new.role = 'admin' and new.status = 'active' then
    perform notify_users(array[new.user_id], 'made_admin', null, new.event_id);
  end if;
  return null;
end;
$$;

drop trigger if exists notify_event_member on event_members;
create trigger notify_event_member
after insert or update of role, status on event_members
for each row execute function trg_notify_event_member();

create or replace function trg_notify_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(old.is_active, true) and not coalesce(new.is_active, true) then
    perform notify_users(
      (select coalesce(array_agg(user_id), '{}') from event_members
        where event_id = new.id and status = 'active'),
      'event_finished', null, new.id);
  end if;
  return null;
end;
$$;

drop trigger if exists notify_event on events;
create trigger notify_event
after update of is_active on events
for each row execute function trg_notify_event();

-- ============================================================================
-- La figura: no se sabe al cerrar el partido, se sabe cuando se llega al
-- quórum de votos. Va enganchado al trigger de ratings que ya recalculaba los
-- puntos. El índice único hace que salga una sola vez aunque sigan votando.
-- ============================================================================
create or replace function notify_mvp_if_revealed(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match matches;
  v_cutoff timestamptz;
  v_eligible int;
  v_voters int;
  v_max numeric;
begin
  select * into v_match from matches where id = p_match_id;
  if v_match.id is null or v_match.status <> 'finished' then return; end if;

  v_cutoff := case when v_match.finished_at is not null
    then v_match.finished_at + (coalesce(v_match.voting_window_hours, 24) || ' hours')::interval
    else null end;

  select count(*) into v_eligible from match_participants
    where match_id = p_match_id and attendance_status = 'confirmed' and user_id is not null;
  select count(distinct rater_id) into v_voters from player_ratings
    where match_id = p_match_id and (v_cutoff is null or created_at <= v_cutoff);

  if v_eligible = 0
     or v_voters::numeric / v_eligible <= coalesce(v_match.mvp_quorum_pct, 50)::numeric / 100 then
    return;
  end if;

  -- Mismo criterio que match_player_points y que computeMvps del cliente:
  -- empate de promedio => varias figuras.
  select max(a) into v_max from (
    select round(avg(rating), 3) a from player_ratings
      where match_id = p_match_id and (v_cutoff is null or created_at <= v_cutoff)
      group by rated_user_id) t;
  if v_max is null then return; end if;

  perform notify_users((
    select coalesce(array_agg(rated_user_id), '{}') from (
      select rated_user_id, round(avg(rating), 3) a from player_ratings
        where match_id = p_match_id and (v_cutoff is null or created_at <= v_cutoff)
        group by rated_user_id) t
    where t.a = v_max
  ), 'you_are_mvp', p_match_id);
end;
$$;

-- Se reemplaza el trigger de puntos para sumarle el aviso de la figura, sin
-- tocar el recálculo.
create or replace function trg_ratings_recalc_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match uuid := coalesce(new.match_id, old.match_id);
begin
  perform recalc_points_for_match(v_match);
  perform notify_mvp_if_revealed(v_match);
  return null;
end;
$$;

-- ============================================================================
-- Los puntos que muestra el panel salen en vivo, no de una copia guardada.
-- Devuelve lo mismo que la tabla del partido, así no pueden discrepar.
-- ============================================================================
create or replace function my_match_points(p_match_ids uuid[])
returns table (match_id uuid, points int)
language sql
security definer
stable
set search_path = public
as $$
  select m, match_player_points(m, auth.uid())
  from unnest(coalesce(p_match_ids, '{}')) m
  where auth.uid() is not null;
$$;

grant execute on function my_match_points(uuid[]) to authenticated;
grant execute on function match_user_ids(uuid, text[]) to authenticated;
grant execute on function match_admin_ids(uuid) to authenticated;
