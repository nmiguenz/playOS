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
 */

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
)

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hola@playosapp.vercel.app',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
)

/** Cuántos avisos se atienden por corrida. */
const BATCH = 200

interface NotificationRow {
  id: string
  user_id: string
  kind: string
  match_id: string | null
  event_id: string | null
  data: Record<string, unknown>
}

Deno.serve(async () => {
  const { data: pending } = await supabase
    .from('notifications')
    .select('id, user_id, kind, match_id, event_id, data')
    .is('pushed_at', null)
    .order('created_at', { ascending: true })
    .limit(BATCH)

  const rows = (pending ?? []) as NotificationRow[]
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

  const byUser = new Map<string, { endpoint: string; p256dh: string; auth: string }[]>()
  for (const s of (subs.data ?? []) as { user_id: string; endpoint: string; p256dh: string; auth: string }[]) {
    const list = byUser.get(s.user_id) ?? []
    list.push(s)
    byUser.set(s.user_id, list)
  }

  // Suscripciones que el navegador ya dio de baja: se limpian, si no se
  // reintentan para siempre.
  const dead: string[] = []

  await Promise.all(rows.flatMap(row => {
    const targets = byUser.get(row.user_id) ?? []
    const payload = JSON.stringify({
      kind: row.kind,
      data: row.data ?? {},
      matchId: row.match_id,
      eventId: row.event_id,
      match: row.match_id ? byMatch.get(row.match_id) ?? null : null,
      event: row.event_id ? byEvent.get(row.event_id) ?? null : null,
    })

    return targets.map(async t => {
      try {
        await webpush.sendNotification(
          { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          payload,
        )
      } catch (err) {
        // 404 y 410 significan que esa suscripción murió.
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) dead.push(t.endpoint)
      }
    })
  }))

  await supabase
    .from('notifications')
    .update({ pushed_at: new Date().toISOString() })
    .in('id', rows.map(r => r.id))

  if (dead.length > 0) {
    await supabase.from('push_subscriptions').delete().in('endpoint', dead)
  }

  return new Response(`mandados ${rows.length}, bajas ${dead.length}`, { status: 200 })
})
