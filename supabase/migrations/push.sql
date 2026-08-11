-- ============================================================================
-- Push al teléfono.
--
-- Correr DESPUÉS de notifications.sql y notifications_v2.sql.
--
-- ANTES HAY QUE:
--   1. Habilitar pg_net en el panel (Database → Extensions → "pg_net").
--   2. Generar las claves VAPID:  npx web-push generate-vapid-keys
--   3. Guardar la privada como secret de Supabase (NUNCA en el repo):
--        supabase secrets set VAPID_PRIVATE_KEY=... VAPID_PUBLIC_KEY=... VAPID_SUBJECT=mailto:...
--   4. Deployar la edge function:  supabase functions deploy send-push
--   5. Poner abajo la URL del proyecto y la service role key.
--
-- CÓMO FUNCIONA
--   notify_users hace UN insert  →  trigger de STATEMENT  →  pg_net.http_post
--   →  edge function send-push  →  service worker  →  notificación
--
-- El trigger es de STATEMENT y no de fila: notify_users inserta con un solo
-- `insert ... select`, así que un partido de 22 avisados dispara UNA llamada
-- HTTP y no veintidós. Y pg_net no espera la respuesta, así que la escritura
-- del usuario no queda colgada de que el push salga.
-- ============================================================================

create table if not exists push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users(id) on delete cascade,
  -- La URL que da el navegador. Identifica al dispositivo: si el mismo teléfono
  -- se vuelve a suscribir, es la misma y se pisa en lugar de duplicarse.
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user on push_subscriptions (user_id);

-- ----------------------------------------------------------------------------
-- RLS: cada uno maneja las suscripciones de sus propios dispositivos.
-- ----------------------------------------------------------------------------
alter table push_subscriptions enable row level security;

drop policy if exists push_select on push_subscriptions;
drop policy if exists push_insert on push_subscriptions;
drop policy if exists push_update on push_subscriptions;
drop policy if exists push_delete on push_subscriptions;
create policy push_select on push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_insert on push_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy push_update on push_subscriptions for update to authenticated using (user_id = auth.uid());
create policy push_delete on push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- ============================================================================
-- El disparador
-- ============================================================================

-- Marca hasta dónde se mandó, para que la función sepa qué filas son nuevas sin
-- que el trigger tenga que pasárselas.
alter table notifications add column if not exists pushed_at timestamptz;
create index if not exists notifications_pending_push
  on notifications (created_at) where pushed_at is null;

-- La URL y la service key salen de Vault, no de un setting de la base.
--
-- `alter database ... set app.settings.x` NO sirve en Supabase: cambiar un
-- parámetro propio pide superusuario y el rol `postgres` no lo es. Da
-- "42501: permission denied to set parameter".
--
-- Vault además las guarda encriptadas, que para una service_role key —que
-- saltea toda la RLS— es lo que corresponde.
create or replace function trg_push_new_notifications()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'push_service_key';

  -- Sin configurar, el push simplemente no sale: la campana sigue andando.
  if v_url is null or v_key is null then return null; end if;

  perform net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key
    ),
    body    := '{}'::jsonb
  );
  return null;
end;
$$;

drop trigger if exists push_new_notifications on notifications;
create trigger push_new_notifications
after insert on notifications
for each statement execute function trg_push_new_notifications();

-- ----------------------------------------------------------------------------
-- Los dos secretos. Correr una vez, reemplazando la service key.
--
-- El delete de arriba lo hace repetible: `create_secret` falla si el nombre ya
-- existe, y así se puede volver a correr sin errores.
--
-- A DIFERENCIA de los settings de la base, esto toma efecto enseguida: no hace
-- falta reiniciar el proyecto.
-- ----------------------------------------------------------------------------
-- delete from vault.secrets where name in ('push_url', 'push_service_key');
--
-- select vault.create_secret(
--   'https://xggmazqwffcuuvadlzaa.supabase.co/functions/v1/send-push', 'push_url');
-- select vault.create_secret('<SERVICE_ROLE_KEY>', 'push_service_key');

-- Verificación:
--   select name from vault.decrypted_secrets where name like 'push%';
--   select count(*) from notifications where pushed_at is null;
--   select status_code, created from net._http_response order by created desc limit 5;
