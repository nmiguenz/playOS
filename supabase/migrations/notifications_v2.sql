-- ============================================================================
-- Tres momentos que la app vivía y no contaba.
--
-- Correr DESPUÉS de notifications.sql.
--
--   * Se completó el partido — el momento que espera todo grupo de WhatsApp.
--   * Arrancó el partido — para los del evento que no están jugando.
--   * Se sumó alguien al evento — para los que lo organizan.
--
-- Es idempotente: redefine funciones y triggers que ya existen.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- notify_users ahora puede incluir al que causó el cambio.
--
-- La regla sigue siendo NO avisarle: el admin que confirma los equipos no
-- necesita que le digan que los confirmó. Pero "se completó el partido" es la
-- excepción, y es la única: el que confirma ES el que completó los cupos, y esa
-- es justamente su buena noticia. Por eso el permiso es explícito y por aviso,
-- no un default.
--
-- OJO: hay que DROPEAR la versión de cinco parámetros antes de crear esta. Un
-- `create or replace` con un parámetro más no la reemplaza: crea una sobrecarga,
-- y entonces cada llamada con cinco argumentos queda ambigua entre las dos.
-- ----------------------------------------------------------------------------
drop function if exists notify_users(uuid[], text, uuid, uuid, jsonb);

create or replace function notify_users(
  p_user_ids      uuid[],
  p_kind          text,
  p_match_id      uuid    default null,
  p_event_id      uuid    default null,
  p_data          jsonb   default '{}',
  p_include_actor boolean default false
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into notifications (user_id, kind, match_id, event_id, data)
  select u, p_kind, p_match_id, p_event_id, coalesce(p_data, '{}')
  from unnest(coalesce(p_user_ids, '{}')) u
  where u is not null
    and (p_include_actor or u is distinct from auth.uid())
  on conflict do nothing;
$$;

-- ----------------------------------------------------------------------------
-- Los dedupes.
--
-- `match_full` y `match_started` van al índice de una-sola-vez: un partido se
-- completa y arranca una vez. Si alguien se baja y vuelve a entrar, el segundo
-- insert choca y no genera un aviso repetido.
--
-- `event_member_joined` NO va, y esto es lo que hay que mirar dos veces: el
-- índice es por (user_id, kind, event_id) y ahí `user_id` es EL QUE RECIBE. Con
-- este aviso adentro, el admin recibiría el primero que se suma y ninguno más:
-- el segundo quedaría deduplicado contra el primero.
-- ----------------------------------------------------------------------------
drop index if exists notifications_once_match;
create unique index notifications_once_match
  on notifications (user_id, kind, match_id)
  where match_id is not null and kind in (
    'match_invited', 'promoted_from_waitlist', 'moved_to_waitlist',
    'teams_confirmed', 'match_cancelled', 'match_finished', 'you_are_mvp',
    'match_full', 'match_started',
    'reminder_today', 'reminder_cutoff', 'reminder_voting',
    'admin_low_players', 'admin_unclosed'
  );

-- ----------------------------------------------------------------------------
-- Quiénes son miembros activos de un evento.
-- ----------------------------------------------------------------------------
create or replace function event_member_ids(p_event_id uuid)
returns uuid[]
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(array_agg(user_id), '{}')
  from event_members
  where event_id = p_event_id and status = 'active' and user_id is not null;
$$;

-- ============================================================================
-- match_participants: se suma "se completó el partido"
-- ============================================================================
create or replace function trg_notify_participant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match matches;
  v_confirmed int;
begin
  if new.user_id is null then return null; end if;   -- invitado sin cuenta
  select * into v_match from matches where id = new.match_id;
  if v_match.id is null or v_match.status not in ('created', 'full') then return null; end if;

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

  -- ¿Se completó? Va a los confirmados y a los admins, y también AL QUE ACABA
  -- DE CONFIRMAR: con él se llenó el partido, es su buena noticia.
  if new.attendance_status = 'confirmed' and v_match.total_slots > 0 then
    select count(*) into v_confirmed from match_participants
      where match_id = new.match_id and attendance_status = 'confirmed';
    if v_confirmed >= v_match.total_slots then
      -- Un admin que además juega está en las dos listas; se deduplica acá y no
      -- se deja librado al índice único.
      perform notify_users((
        select array(
          select unnest(match_user_ids(new.match_id, array['confirmed']))
          union
          select unnest(match_admin_ids(new.match_id))
        )
      ), 'match_full', new.match_id, null, '{}', true);
    end if;
  end if;

  return null;
end;
$$;

drop trigger if exists notify_participant on match_participants;
create trigger notify_participant
after insert or update of attendance_status on match_participants
for each row execute function trg_notify_participant();

-- ============================================================================
-- matches: se suma "arrancó el partido"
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

    -- Arrancó. NO va a los que están en la cancha: ellos ya lo saben. Va a los
    -- del evento que no juegan, que pueden seguirlo en vivo desde la app.
    elsif new.status = 'in_progress' and new.event_id is not null then
      perform notify_users((
        select array(
          select unnest(event_member_ids(new.event_id))
          except
          select unnest(match_user_ids(new.id, array['invited', 'confirmed', 'waitlist']))
        )
      ), 'match_started', new.id);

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

-- ============================================================================
-- event_members: se suma "se sumó alguien al evento"
-- ============================================================================
create or replace function trg_notify_event_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_joined boolean := false;
begin
  if new.user_id is null then return null; end if;

  if tg_op = 'INSERT' then
    if new.status = 'invited' then
      perform notify_users(array[new.user_id], 'event_invited', null, new.event_id);
    end if;
    v_joined := new.status = 'active';
  else
    if old.role is distinct from new.role and new.role = 'admin' and new.status = 'active' then
      perform notify_users(array[new.user_id], 'made_admin', null, new.event_id);
    end if;
    -- Aceptar la invitación o confirmar un partido del evento: desde la vereda
    -- del admin las dos son lo mismo, hay uno más.
    v_joined := old.status is distinct from new.status and new.status = 'active';
  end if;

  if v_joined then
    perform notify_users(
      (select coalesce(array_agg(user_id), '{}') from event_members
        where event_id = new.event_id and role = 'admin' and status = 'active'
          and user_id is distinct from new.user_id),
      'event_member_joined', null, new.event_id,
      jsonb_build_object('name', display_name_of(new.user_id))
    );
  end if;

  return null;
end;
$$;

drop trigger if exists notify_event_member on event_members;
create trigger notify_event_member
after insert or update of role, status on event_members
for each row execute function trg_notify_event_member();
