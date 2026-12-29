# Poner en marcha el push

Los avisos ya andan adentro de la app sin nada de esto. Lo de acá es solo para
que además suenen en el teléfono.

Hay que hacerlo **una vez**, en este orden.

## 1. Habilitar `pg_net`

Panel de Supabase → **Database → Extensions** → buscar `pg_net` → Enable.

Es la que le permite a la base llamar a la edge function. Igual que `pg_cron`,
que ya está.

## 2. Generar las claves VAPID

```bash
npx web-push generate-vapid-keys
```

Devuelve un par. **La privada no va nunca al repo.**

## 3. Guardar los secretos y deployar la función

```bash
supabase secrets set \
  VAPID_PUBLIC_KEY=<la publica> \
  VAPID_PRIVATE_KEY=<la privada> \
  VAPID_SUBJECT=mailto:tu@correo.com

supabase functions deploy send-push
```

## 4. La clave pública, del lado del cliente

En `.env.local` y en las variables de entorno de Vercel:

```
VITE_VAPID_PUBLIC_KEY=<la publica>
```

Sin esto el hook devuelve `unsupported` y la fila para activar no aparece.

## 5. Correr las migraciones

En el editor SQL, en este orden:

1. `notifications_v2.sql` — los tres avisos nuevos
2. `push.sql` — la tabla de suscripciones y el disparador
3. `push_delivery.sql` — que el aviso salga una vez y salga siempre
4. `voting_reminders.sql` — avisar para votar: al terminar, a las 12 h y una hora
   antes del cierre (los dos últimos, solo a quien no votó). Va **después** del
   frontend: trae un aviso nuevo que el service worker viejo no conoce

## 6. Decirle a la base a dónde llamar

Los dos valores van a **Vault**, no a un setting de la base.
`alter database ... set app.settings.x` pide superusuario y el rol `postgres` de
Supabase no lo es: devuelve `42501: permission denied to set parameter`.

Vault además los guarda encriptados, que para una service_role key —que saltea
toda la RLS— es lo que corresponde. Y no quedan escritos adentro de la función,
a la vista de cualquiera que lea el esquema.

```sql
-- Repetible: create_secret falla si el nombre ya existe.
delete from vault.secrets where name in ('push_url', 'push_service_key');

select vault.create_secret(
  'https://xggmazqwffcuuvadlzaa.supabase.co/functions/v1/send-push', 'push_url');

select vault.create_secret('<SERVICE_ROLE_KEY>', 'push_service_key');
```

La service role key está en **Settings → API → service_role**. No va a ningún
archivo del proyecto: se pega directo en el editor SQL.

Toma efecto enseguida, **no hace falta reiniciar**. Para comprobar:

```sql
select name from vault.decrypted_secrets where name like 'push%';
```

Tienen que aparecer los dos.

---

## Probar

1. Abrir la app, tocar la campana, **Activá los avisos en este teléfono**.
2. Desde otra cuenta, cargar un gol o confirmar los equipos.
3. Tiene que sonar con la app cerrada.

**En iPhone hay que instalar PlayOS en la pantalla de inicio primero.** Sin eso
el push no existe — no es un bug de la app, es cómo funciona iOS. Por eso la
fila de activación lo dice.

### Si no llega

```sql
-- ¿Quedaron avisos sin mandar?
select count(*) from notifications where pushed_at is null;

-- ¿Qué contestó la edge function?
select status_code, content from net._http_response order by created desc limit 5;

-- ¿Hay suscripciones?
select user_id, created_at from push_subscriptions;
```

Cómo se lee cada cosa:

- **`pushed_at` en null y `net._http_response` vacío**: falta el paso 6.
- **`pushed_at` en null con respuestas 200**: el aviso falló y **volvió al pozo a
  propósito** (ver `push_delivery.sql`). Sale en el próximo intento; la función
  se re-encola sola. Si sigue ahí después de 30 minutos, se dio por perdido: el
  motivo está en los logs de la función (Edge Functions → send-push → Logs).
- **Un 503**: falta alguno de los secretos VAPID del paso 3. El texto de la
  respuesta lo dice.
- **El contenido dice `reintentan N`**: N avisos no salieron y van a volver a
  intentarse. `bajas N` son teléfonos que se dieron de baja solos (404/410) y se
  limpiaron de `push_subscriptions`; eso es normal y no es un error.

Para ver si el disparador está trabajando de más, comparar antes y después de una
corrida del cron **sin avisos nuevos**: el número no tiene que moverse.

```sql
select count(*) from net._http_response where created > now() - interval '1 hour';
```
