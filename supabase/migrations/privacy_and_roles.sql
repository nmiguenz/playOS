-- ============================================================================
-- Cierra dos agujeros de rls_policies.sql:
--   1. Cualquiera podía hacerse admin de un evento (insertando o editando su
--      propia fila de event_members).
--   2. Cualquiera podía leer el email y la fecha de nacimiento de los demás.
--
-- ORDEN DE DEPLOY. Al revés, se corta la app para los que ya la tienen abierta:
--   1. supabase functions deploy login-with-username --no-verify-jwt
--   2. Deployar el frontend (pide columnas con nombre en vez de `users(*)`).
--   3. Correr este archivo.
-- Se puede volver a correr sin romper nada. No modifica datos.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Roles del evento
-- ----------------------------------------------------------------------------
create or replace function is_event_admin(p_event_id uuid, p_uid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from events e where e.id = p_event_id and e.main_organizer_id = p_uid
  ) or exists (
    select 1 from event_members em
    where em.event_id = p_event_id and em.user_id = p_uid
      and em.role = 'admin' and em.status = 'active'
  );
$$;
revoke execute on function is_event_admin(uuid, uuid) from public, anon;
grant execute on function is_event_admin(uuid, uuid) to authenticated;

drop policy if exists event_members_insert on event_members;
create policy event_members_insert on event_members for insert to authenticated with check (
  is_event_admin(event_id, auth.uid())
  or (user_id = auth.uid() and role = 'member')
);

drop policy if exists event_members_update on event_members;
create policy event_members_update on event_members for update to authenticated
  using (user_id = auth.uid() or is_event_admin(event_id, auth.uid()))
  with check (user_id = auth.uid() or is_event_admin(event_id, auth.uid()));

-- Una policy no puede comparar la fila vieja con la nueva, y eso hace falta para
-- distinguir "acepto la invitación" de "me asciendo". Además el trigger vale
-- aunque en la base haya otra policy permisiva que no esté en el repo.
--
-- Es SECURITY INVOKER a propósito: `current_user` tiene que ser el rol real.
-- Las RPC security definer, el service role y el SQL editor pasan de largo.
create or replace function guard_event_member_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;

  if tg_op = 'INSERT' then
    if new.role = 'admin' and not is_event_admin(new.event_id, auth.uid()) then
      raise exception 'Solo un admin del evento puede dar el rol de admin' using errcode = '42501';
    end if;
    return new;
  end if;

  if is_event_admin(old.event_id, auth.uid())
     and (new.event_id = old.event_id or is_event_admin(new.event_id, auth.uid())) then
    return new;
  end if;

  if new.event_id <> old.event_id or new.user_id <> old.user_id then
    raise exception 'La membresía no se puede pasar a otro evento ni a otro usuario' using errcode = '42501';
  end if;
  if new.role = 'admin' and old.role is distinct from 'admin' then
    raise exception 'Solo un admin del evento puede dar el rol de admin' using errcode = '42501';
  end if;
  -- Al irse, la fila conserva role = 'admin'. Si vuelve por su cuenta (confirmar
  -- un partido del evento lo reactiva), vuelve como miembro.
  if new.role = 'admin' and old.status = 'left' and new.status <> 'left' then
    new.role := 'member';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_event_member_role on event_members;
create trigger guard_event_member_role
before insert or update on event_members
for each row execute function guard_event_member_role();

-- ----------------------------------------------------------------------------
-- 2. Datos privados del usuario
-- ----------------------------------------------------------------------------
-- RLS filtra filas, no columnas: la privacidad de una columna va por GRANT.
-- OJO: desde acá `select *` sobre users falla para el cliente. La lista tiene
-- que coincidir con USER_COLUMNS (src/lib/userColumns.ts). Quedan afuera email,
-- date_of_birth, latitude y longitude; una columna nueva nace privada.
revoke select on users from public, anon, authenticated;
grant select (id, username, first_name, last_name, profile_photo_url, city, country,
              general_position, specific_position, favorite_event_id, global_points,
              display_name, created_at) on users to authenticated;

-- Los propios, solo para uno mismo.
create or replace function my_private_profile()
returns table (email text, date_of_birth date)
language sql
security definer
stable
set search_path = public
as $$
  select u.email::text, u.date_of_birth::date from users u where u.id = auth.uid();
$$;
revoke execute on function my_private_profile() from public, anon;
grant execute on function my_private_profile() to authenticated;

-- Alta con Google: ¿el email de ESTA sesión ya es de otra cuenta? No recibe el
-- email por parámetro, así no sirve para averiguar quién está registrado.
create or replace function my_email_is_taken()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from users u
    where lower(u.email) = lower(auth.jwt() ->> 'email') and u.id <> auth.uid()
  );
$$;
revoke execute on function my_email_is_taken() from public, anon;
grant execute on function my_email_is_taken() to authenticated;

-- Dos objetos creados a mano en Supabase (no están en estas migraciones) que
-- devolvían lo mismo por otro lado:
--   users_with_age         una vista corre como su dueño y saltea RLS y grants.
--   get_email_by_username  daba el email de cualquiera, incluso sin sesión. Lo
--                          reemplaza la edge function login-with-username.
do $$
declare
  f regprocedure;
begin
  if to_regclass('public.users_with_age') is not null then
    revoke all on public.users_with_age from public, anon, authenticated;
  end if;
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_email_by_username'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;

commit;
