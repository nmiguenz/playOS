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

## 6. Decirle a la base a dónde llamar

Al final de `push.sql` hay dos líneas comentadas. Descomentarlas con los valores
del proyecto y correrlas:

```sql
alter database postgres set app.settings.push_url
  to 'https://xggmazqwffcuuvadlzaa.supabase.co/functions/v1/send-push';
alter database postgres set app.settings.service_key to '<SERVICE_ROLE_KEY>';
```

La service role key está en **Settings → API → service_role**. No va a ningún
archivo del proyecto: se pega directo en el editor SQL y queda como setting de
la base.

Toman efecto en conexiones nuevas: **reiniciar el proyecto** (Settings → Restart).

Van como settings de la base y no escritos adentro de la función para que no
queden a la vista de cualquiera que lea el esquema.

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

Si `pushed_at` queda en null y no hay respuestas en `net._http_response`, lo que
falta es el paso 6.
