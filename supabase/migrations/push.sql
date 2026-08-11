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

create or replace function trg_push_new_notifications()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_url text := current_setting('app.settings.push_url', true);
  v_key text := current_setting('app.settings.service_key', true);
begin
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
-- La configuración. Reemplazar por los valores del proyecto y correr.
-- Van como settings de la base para no quedar escritos en el cuerpo de la
-- función, que cualquiera con acceso al esquema puede leer.
-- ----------------------------------------------------------------------------
-- alter database postgres set app.settings.push_url  to 'https://<PROJECT>.supabase.co/functions/v1/send-push';
-- alter database postgres set app.settings.service_key to '<SERVICE_ROLE_KEY>';
--
-- Toman efecto en conexiones nuevas: reiniciar el proyecto después.

-- Verificación:
--   select count(*) from notifications where pushed_at is null;
--   select * from net._http_response order by created desc limit 5;
