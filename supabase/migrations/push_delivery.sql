-- ============================================================================
-- Que el push salga UNA vez y salga SIEMPRE
--
-- Correr DESPUÉS de push.sql. Arregla tres cosas de la entrega:
--
-- 1. DOBLE ENVÍO. La función leía `where pushed_at is null` y marcaba al final.
--    Entre esas dos cosas hay una ventana entera, y el disparador es un trigger
--    de statement: un partido que genera avisos mientras el cron corre deja dos
--    invocaciones solapadas leyendo el mismo lote. El usuario recibía el mismo
--    aviso dos veces. Ahora el lote se RECLAMA: se marca y se devuelve en una
--    sola sentencia, con `skip locked` para que la segunda corrida agarre otro.
--
-- 2. AVISO PERDIDO EN SILENCIO. Marcar acá y no al final es lo que permite que
--    la función devuelva al pozo (pushed_at = null) solo lo que falló por algo
--    transitorio. Antes se marcaba TODO el lote, con o sin éxito: un 429 de FCM
--    o un timeout era un aviso perdido para siempre y sin rastro.
--
-- 3. LLAMADAS AL PEDO. El trigger corría por cada `insert`, aunque el
--    `on conflict do nothing` no hubiera insertado nada. notify_scheduled()
--    llama a notify_users() dentro de cinco loops sobre partidos, así que cada
--    corrida horaria disparaba decenas de net.http_post para no mandar nada.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Reclamar el lote
--
-- Devuelve además los puntos del partido cerrado, que es el contexto que le
-- faltaba al push: el teléfono decía "Cerró el partido" y la campana "Cerró el
-- partido: +3 puntos". No se puede pedir desde la edge function porque
-- my_match_points() se apoya en auth.uid() y ahí no hay sesión, solo la service
-- key. Sale de match_player_points(), la misma que alimenta la tabla del
-- partido, así el número no puede discrepar.
-- ----------------------------------------------------------------------------
create or replace function claim_push_batch(p_limit int default 200)
returns table (
  id uuid,
  user_id uuid,
  kind text,
  match_id uuid,
  event_id uuid,
  data jsonb,
  points int,
  -- Para decidir si todavía vale la pena reintentar uno que falló.
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  update notifications n
  set pushed_at = now()
  where n.id in (
    select c.id from notifications c
    where c.pushed_at is null
    order by c.created_at
    limit p_limit
    for update skip locked
  )
  -- Todo calificado con `n.`: los nombres de `returns table` también están en
  -- alcance acá, y sin calificar quedarían ambiguos.
  returning
    n.id, n.user_id, n.kind, n.match_id, n.event_id, n.data,
    case when n.kind = 'match_finished' and n.match_id is not null
         then match_player_points(n.match_id, n.user_id) end,
    n.created_at;
$$;

-- Solo la edge function. Un cliente no tiene por qué poder vaciar la cola.
revoke all on function claim_push_batch(int) from public, anon, authenticated;
grant execute on function claim_push_batch(int) to service_role;

-- ----------------------------------------------------------------------------
-- El disparador, ahora con tabla de transición
--
-- La condición va en el CUERPO y no en un `when`: PostgreSQL no admite tablas
-- de transición en la cláusula `when` de un trigger de sentencia.
-- ----------------------------------------------------------------------------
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
  -- El insert no insertó nada (todo chocó contra el índice de "una sola vez").
  perform 1 from ins limit 1;
  if not found then return null; end if;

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
referencing new table as ins
for each statement execute function trg_push_new_notifications();

-- Verificación:
--   -- lo que quedó sin mandar (debería volver a 0 solo):
--   select count(*) from notifications where pushed_at is null;
--   -- que el trigger dejó de disparar de gusto: correr notify_scheduled() sin
--   -- avisos nuevos y comparar antes/después:
--   select count(*) from net._http_response where created > now() - interval '1 hour';
