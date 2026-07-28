-- ============================================================================
-- RLS: cerrar escrituras ajenas manteniendo los flujos legítimos.
-- Correr DESPUÉS de deployar los cambios de cliente que usan las RPC nuevas
-- (recompute_invitations, set_winner_photo). Si se activa antes, se rompen la
-- lista de espera y la foto del ganador.
-- Lectura queda amplia para `authenticated` (beta). Escrituras acotadas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper: ¿el usuario es organizador del partido o admin del evento?
-- ----------------------------------------------------------------------------
create or replace function is_match_admin(p_match_id uuid, p_uid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from matches m
    where m.id = p_match_id
      and (
        m.created_by = p_uid
        or exists (
          select 1 from event_members em
          where em.event_id = m.event_id and em.user_id = p_uid
            and em.role = 'admin' and em.status = 'active'
        )
      )
  );
$$;
grant execute on function is_match_admin(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- RPC: recalcular invitado/espera server-side (reemplaza la escritura de
-- filas ajenas desde el cliente). Prioridad = promedio de asistencia ajustado
-- (played+1.5)/(total+3) sobre partidos finalizados anteriores del evento;
-- tie-aware; pasado el cierre de confirmación, todos quedan "invitado".
-- ----------------------------------------------------------------------------
create or replace function recompute_invitations(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match matches;
  v_confirmed int;
  v_available int;
  v_cutoff_ts timestamp;
  v_cutoff_passed boolean;
begin
  select * into v_match from matches where id = p_match_id;
  if v_match.id is null then return; end if;
  if v_match.status not in ('created', 'full') then return; end if;

  v_cutoff_ts := (v_match.match_date::text || ' ' || v_match.start_time::text)::timestamp
                 - (coalesce(v_match.confirm_cutoff_hours, 6) || ' hours')::interval;
  v_cutoff_passed := localtimestamp >= v_cutoff_ts;

  select count(*) into v_confirmed from match_participants
    where match_id = p_match_id and attendance_status = 'confirmed';
  v_available := v_match.total_slots - v_confirmed;

  with pool as (
    select mp.id, mp.attendance_status,
      (
        select (count(*) filter (where h.attendance_status = 'confirmed')::numeric + 1.5)
             / (count(*) filter (where h.attendance_status in ('confirmed', 'absent'))::numeric + 3.0)
        from match_participants h
        join matches m2 on m2.id = h.match_id
        where h.user_id = mp.user_id
          and m2.event_id = v_match.event_id
          and m2.status = 'finished'
          and h.match_id <> p_match_id
      ) as score
    from match_participants mp
    where mp.match_id = p_match_id
      and mp.attendance_status in ('invited', 'waitlist')
  ),
  ranked as (
    select id, attendance_status, coalesce(score, 0.5) as score,
      row_number() over (order by coalesce(score, 0.5) desc) as rn,
      count(*) over () as total
    from pool
  ),
  targets as (
    select id, attendance_status,
      case
        when v_cutoff_passed then 'invited'
        when v_available <= 0 then 'waitlist'
        when total <= v_available then 'invited'
        when score >= (select score from ranked where rn = v_available) then 'invited'
        else 'waitlist'
      end as target
    from ranked
  )
  update match_participants mp
    set attendance_status = t.target
    from targets t
    where mp.id = t.id and mp.attendance_status <> t.target;
end;
$$;
grant execute on function recompute_invitations(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- RPC: setear la foto del equipo ganador con validación de permisos.
-- - Subir (p_url no nulo): cualquier confirmado si no hay foto; solo admin si
--   ya hay (reemplazo).
-- - Ajustar posición (p_url nulo): confirmado o admin.
-- ----------------------------------------------------------------------------
create or replace function set_winner_photo(p_match_id uuid, p_url text, p_pos int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing text;
  v_is_admin boolean := is_match_admin(p_match_id, auth.uid());
  v_is_confirmed boolean;
begin
  if v_uid is null then raise exception 'No autenticado'; end if;
  select winner_photo_url into v_existing from matches where id = p_match_id;
  select exists (
    select 1 from match_participants
    where match_id = p_match_id and user_id = v_uid and attendance_status = 'confirmed'
  ) into v_is_confirmed;

  if not v_is_admin and not v_is_confirmed then
    raise exception 'Sin permiso para la foto del partido';
  end if;

  if p_url is not null then
    if v_existing is not null and v_existing <> '' and not v_is_admin then
      raise exception 'Solo un admin puede reemplazar la foto';
    end if;
    update matches set winner_photo_url = p_url, winner_photo_pos = coalesce(p_pos, 50)
      where id = p_match_id;
  else
    update matches set winner_photo_pos = p_pos where id = p_match_id;
  end if;
end;
$$;
grant execute on function set_winner_photo(uuid, text, int) to anon, authenticated;

-- ============================================================================
-- Policies
-- ============================================================================

-- ---- users -----------------------------------------------------------------
alter table users enable row level security;
drop policy if exists users_select on users;
drop policy if exists users_insert on users;
drop policy if exists users_update on users;
create policy users_select on users for select to authenticated using (true);
create policy users_insert on users for insert to authenticated with check (id = auth.uid());
create policy users_update on users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Column-level: el cliente NO puede escribir global_points (solo las RPC de puntos).
revoke update on users from authenticated;
grant update (username, first_name, last_name, email, profile_photo_url, date_of_birth,
              city, country, latitude, longitude, general_position, specific_position,
              favorite_event_id, display_name) on users to authenticated;

-- ---- events ----------------------------------------------------------------
alter table events enable row level security;
drop policy if exists events_select on events;
drop policy if exists events_insert on events;
drop policy if exists events_update on events;
create policy events_select on events for select to authenticated using (true);
create policy events_insert on events for insert to authenticated with check (main_organizer_id = auth.uid());
create policy events_update on events for update to authenticated using (
  main_organizer_id = auth.uid()
  or exists (select 1 from event_members em where em.event_id = events.id and em.user_id = auth.uid() and em.role = 'admin' and em.status = 'active')
);

-- ---- event_members ---------------------------------------------------------
alter table event_members enable row level security;
drop policy if exists event_members_select on event_members;
drop policy if exists event_members_insert on event_members;
drop policy if exists event_members_update on event_members;
create policy event_members_select on event_members for select to authenticated using (true);
create policy event_members_insert on event_members for insert to authenticated with check (
  user_id = auth.uid()
  or exists (select 1 from events e where e.id = event_id and e.main_organizer_id = auth.uid())
  or exists (select 1 from event_members em where em.event_id = event_members.event_id and em.user_id = auth.uid() and em.role = 'admin' and em.status = 'active')
);
create policy event_members_update on event_members for update to authenticated using (
  user_id = auth.uid()
  or exists (select 1 from events e where e.id = event_id and e.main_organizer_id = auth.uid())
  or exists (select 1 from event_members em where em.event_id = event_members.event_id and em.user_id = auth.uid() and em.role = 'admin' and em.status = 'active')
);

-- ---- matches ---------------------------------------------------------------
alter table matches enable row level security;
drop policy if exists matches_select on matches;
drop policy if exists matches_insert on matches;
drop policy if exists matches_update on matches;
create policy matches_select on matches for select to authenticated using (true);
create policy matches_insert on matches for insert to authenticated with check (created_by = auth.uid());
create policy matches_update on matches for update to authenticated using (is_match_admin(id, auth.uid()));

-- ---- match_participants ----------------------------------------------------
alter table match_participants enable row level security;
drop policy if exists mp_select on match_participants;
drop policy if exists mp_insert on match_participants;
drop policy if exists mp_update on match_participants;
drop policy if exists mp_delete on match_participants;
create policy mp_select on match_participants for select to authenticated using (true);
create policy mp_insert on match_participants for insert to authenticated with check (
  user_id = auth.uid() or is_match_admin(match_id, auth.uid())
);
create policy mp_update on match_participants for update to authenticated using (
  user_id = auth.uid() or is_match_admin(match_id, auth.uid())
);
create policy mp_delete on match_participants for delete to authenticated using (
  is_match_admin(match_id, auth.uid())
);

-- ---- goals -----------------------------------------------------------------
alter table goals enable row level security;
drop policy if exists goals_select on goals;
drop policy if exists goals_insert on goals;
drop policy if exists goals_delete on goals;
create policy goals_select on goals for select to authenticated using (true);
create policy goals_insert on goals for insert to authenticated with check (is_match_admin(match_id, auth.uid()));
create policy goals_delete on goals for delete to authenticated using (is_match_admin(match_id, auth.uid()));

-- ---- player_ratings --------------------------------------------------------
alter table player_ratings enable row level security;
drop policy if exists pr_select on player_ratings;
drop policy if exists pr_insert on player_ratings;
drop policy if exists pr_delete on player_ratings;
create policy pr_select on player_ratings for select to authenticated using (true);
create policy pr_insert on player_ratings for insert to authenticated with check (rater_id = auth.uid());
create policy pr_delete on player_ratings for delete to authenticated using (rater_id = auth.uid());

-- ---- places (cache compartida) ---------------------------------------------
alter table places enable row level security;
drop policy if exists places_select on places;
drop policy if exists places_insert on places;
create policy places_select on places for select to authenticated using (true);
create policy places_insert on places for insert to authenticated with check (true);

-- ---- badges / user_stats (solo lectura para el cliente) --------------------
alter table badges enable row level security;
drop policy if exists badges_select on badges;
create policy badges_select on badges for select to authenticated using (true);

alter table user_stats enable row level security;
drop policy if exists user_stats_select on user_stats;
create policy user_stats_select on user_stats for select to authenticated using (true);

-- Nota: las edge functions (recalculate-user-stats, award-badges) usan el
-- service role, que ignora RLS; por eso badges/user_stats no necesitan policies
-- de escritura para el cliente.
