import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
// Por `npm:` y no por esm.sh: web-push es una librería de Node y depende de
// `crypto`. El runtime de Supabase resuelve los builtins de Node con este
// especificador; con esm.sh queda a merced del polyfill.
import webpush from 'npm:web-push@3.6.7'

/**
 * Manda al teléfono los avisos que todavía no se mandaron.
 *
 * La dispara un trigger de statement en `notifications` (ver push.sql), así que
 * un partido de 22 avisados llega acá como UNA llamada y no veintidós.
 *
 * ESTA FUNCIÓN NO ESCRIBE TEXTO. Manda `kind`, los ids y un contexto mínimo; la
 * frase la arma el service worker con `notificationCopy()`, el mismo módulo que
 * usa la campana. Si el título se armara acá, el castellano de los avisos
 * quedaría escrito dos veces y se desincronizaría en la primera corrección.
 *
 * EL LOTE SE RECLAMA, NO SE LEE (ver push_delivery.sql). `claim_push_batch()`
 * marca y devuelve en una sola sentencia: sin eso, dos invocaciones solapadas
 * —muy fácil, porque el cron inserta de a un partido por vuelta— leen el mismo
 * lote y el usuario recibe todo dos veces. Lo que falla por algo transitorio se
 * devuelve al pozo al final.
 */

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
})

/** Cuántos avisos se atienden por corrida. */
const BATCH = 200

/**
 * Hasta cuándo vale la pena reintentar un aviso que falló.
 *
 * Sin esto, un endpoint que devuelve 500 para siempre se reintenta para siempre.
 * Media hora tarde, un "hoy jugás" ya no sirve.
 */
const RETRY_WINDOW_MS = 30 * 60_000

/** Tope de veces que la función se vuelve a llamar sola para vaciar la cola. */
const MAX_DEPTH = 5

interface ClaimedRow {
  id: string
  user_id: string
  kind: string
  match_id: string | null
  event_id: string | null
  data: Record<string, unknown>
  points: number | null
  created_at: string
}

interface Subscription {
  endpoint: string
  p256dh: string
  auth: string
}

/** Los VAPID se leen por invocación y no al cargar el módulo: si falta uno, se
 * responde 503 con un texto que se entiende, en vez de reventar al arrancar y
 * dejar como único síntoma un status raro en net._http_response. */
function configureVapid(): string | null {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!publicKey || !privateKey) {
    return 'faltan VAPID_PUBLIC_KEY o VAPID_PRIVATE_KEY (supabase secrets set)'
  }
  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hola@playosapp.vercel.app',
    publicKey,
    privateKey,
  )
  return null
}

Deno.serve(async req => {
  const missing = configureVapid()
  if (missing) {
    console.error(missing)
    return new Response(missing, { status: 503 })
  }

  // Profundidad de la re-invocación: la manda la corrida anterior.
  let depth = 0
  try {
    const body = await req.json()
    depth = Number(body?.depth) || 0
  } catch {
    // El trigger manda '{}'; una llamada sin body tampoco es un problema.
  }

  const { data: claimed, error } = await supabase.rpc('claim_push_batch', { p_limit: BATCH })
  if (error) {
    console.error('no se pudo reclamar el lote:', error.message)
    return new Response(error.message, { status: 500 })
  }

  const rows = (claimed ?? []) as ClaimedRow[]
  if (rows.length === 0) return new Response('nada que mandar', { status: 200 })

  // El contexto que necesita el texto: cuándo y dónde es el partido, cómo se
  // llama el evento. Se pide una vez para todo el lote, no una por aviso.
  const matchIds = [...new Set(rows.map(r => r.match_id).filter(Boolean))] as string[]
  const eventIds = [...new Set(rows.map(r => r.event_id).filter(Boolean))] as string[]
  const userIds = [...new Set(rows.map(r => r.user_id))]

  const [matches, events, subs] = await Promise.all([
    matchIds.length
      ? supabase.from('matches').select('id, match_date, start_time, location_name').in('id', matchIds)
      : Promise.resolve({ data: [] }),
    eventIds.length
      ? supabase.from('events').select('id, event_name').in('id', eventIds)
      : Promise.resolve({ data: [] }),
    supabase.from('push_subscriptions').select('*').in('user_id', userIds),
  ])

  const byMatch = new Map((matches.data ?? []).map((m: { id: string }) => [m.id, m]))
  const byEvent = new Map((events.data ?? []).map((e: { id: string }) => [e.id, e]))

  const byUser = new Map<string, Subscription[]>()
  for (const s of (subs.data ?? []) as (Subscription & { user_id: string })[]) {
    const list = byUser.get(s.user_id) ?? []
    list.push(s)
    byUser.set(s.user_id, list)
  }

  // Suscripciones que el navegador ya dio de baja: se limpian, si no se
  // reintentan para siempre.
  const dead = new Set<string>()
  // Avisos que no salieron por algo que puede andar en un rato.
  const retry: string[] = []

  await Promise.all(rows.map(async row => {
    const targets = byUser.get(row.user_id) ?? []
    // Sin teléfono no hay nada que reintentar: el aviso ya está en la campana.
    if (targets.length === 0) return

    const payload = JSON.stringify({
      kind: row.kind,
      data: row.data ?? {},
      matchId: row.match_id,
      eventId: row.event_id,
      match: row.match_id ? byMatch.get(row.match_id) ?? null : null,
      event: row.event_id ? byEvent.get(row.event_id) ?? null : null,
      points: row.points,
    })

    let delivered = 0
    let transient = 0

    await Promise.all(targets.map(async t => {
      try {
        await webpush.sendNotification(
          { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          payload,
        )
        delivered++
      } catch (err) {
        // 404 y 410 significan que esa suscripción murió: no es un fallo del
        // aviso, es un teléfono que ya no está.
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          dead.add(t.endpoint)
          return
        }
        transient++
        console.error(`push ${row.kind} → ${status ?? 'sin status'}:`, (err as Error).message)
      }
    }))

    // Se reintenta solo si NADIE lo recibió y el fallo puede pasar. Que un
    // teléfono viejo dé 410 no tiene que hacer volver un aviso ya entregado en
    // los otros dos.
    if (delivered === 0 && transient > 0) retry.push(row.id)
  }))

  // Al pozo, para la próxima corrida. Pasada la ventana se da por perdido: un
  // aviso viejo que llega tarde molesta más de lo que sirve.
  const floor = Date.now() - RETRY_WINDOW_MS
  const byId = new Map(rows.map(r => [r.id, r]))
  const worthRetrying = retry.filter(id => {
    const at = byId.get(id)?.created_at
    return !at || new Date(at).getTime() > floor
  })
  if (worthRetrying.length > 0) {
    await supabase.from('notifications').update({ pushed_at: null }).in('id', worthRetrying)
  }

  if (dead.size > 0) {
    await supabase.from('push_subscriptions').delete().in('endpoint', [...dead])
  }

  // Quedó cola: o el lote llegó al tope, o algo vuelve para el próximo intento.
  // Sin esto, lo que pasa de BATCH espera al siguiente aviso que alguien genere,
  // que puede ser mañana.
  const pending = rows.length === BATCH || worthRetrying.length > 0
  if (pending && depth < MAX_DEPTH) {
    // Sin await: no hay que hacer esperar al trigger que nos llamó.
    fetch(`${SUPABASE_URL}/functions/v1/send-push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
      body: JSON.stringify({ depth: depth + 1 }),
    }).catch(err => console.error('no se pudo re-encolar:', err.message))
  }

  return new Response(
    `mandados ${rows.length - worthRetrying.length}, reintentan ${worthRetrying.length}, bajas ${dead.size}`,
    { status: 200 },
  )
})
