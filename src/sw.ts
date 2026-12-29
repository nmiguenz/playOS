/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { clientsClaim } from 'workbox-core'
import { notificationCopy } from '@/utils/notificationCopy'
import type { NotificationData, NotificationKind } from '@/types/database.types'

declare const self: ServiceWorkerGlobalScope

/**
 * El service worker de PlayOS.
 *
 * Antes lo generaba `vite-plugin-pwa` solo (`generateSW`). Pasó a escribirse a
 * mano porque un service worker generado no puede recibir push, y con eso la
 * campana solo llegaba con la app abierta.
 *
 * LO PRIMERO ES EL PRECACHE. La app se usa en la cancha, con mala señal: si
 * esto se rompe, deja de andar sin conexión, que es para lo que se hizo PWA.
 * `self.__WB_MANIFEST` lo inyecta el plugin en build.
 */
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

self.skipWaiting()
clientsClaim()

interface PushPayload {
  kind: NotificationKind
  data: NotificationData
  matchId: string | null
  eventId: string | null
  match: { id: string; match_date: string; start_time: string; location_name: string | null } | null
  event: { id: string; event_name: string } | null
  /**
   * Los puntos del partido que cerró. Vienen calculados desde la base (ver
   * claim_push_batch en push_delivery.sql) porque son parte del texto: sin
   * esto el teléfono decía "Cerró el partido" y la campana, para el mismo
   * aviso, "Cerró el partido: +3 puntos".
   */
  points: number | null
}

/**
 * El texto se arma ACÁ, con el mismo `notificationCopy()` que usa la campana.
 *
 * La edge function manda `kind` + ids + el contexto mínimo y no escribe ni una
 * palabra: si armara el título del lado del servidor, el castellano de los
 * avisos quedaría escrito dos veces y se desincronizaría en la primera
 * corrección de redacción.
 */
self.addEventListener('push', event => {
  // Con `userVisibleOnly: true` no mostrar nada no es gratis: el navegador pone
  // su propio cartel de "este sitio se actualizó en segundo plano". Ante un push
  // sin cuerpo o con un JSON que no se entiende, es mejor decir algo nuestro.
  const fallback = () => event.waitUntil(
    self.registration.showNotification('PlayOS', {
      body: 'Tenés una novedad.',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      data: { href: '/' },
    }),
  )

  if (!event.data) return fallback()

  let payload: PushPayload
  try {
    payload = event.data.json() as PushPayload
  } catch {
    return fallback()
  }

  const copy = notificationCopy(payload.kind, payload.data ?? {}, {
    match: payload.match,
    event: payload.event,
    points: payload.points,
  })
  // Un aviso más nuevo que este service worker: la base ya lo manda y acá
  // todavía no tiene texto.
  if (!copy) return fallback()

  // `renotify` no está en los tipos de TypeScript.
  const options: NotificationOptions & { renotify: boolean } = {
    body: copy.detail ?? undefined,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    // Los avisos del mismo partido se reemplazan entre sí en vez de apilarse.
    tag: payload.matchId ?? payload.eventId ?? payload.kind,
    // Sin esto el reemplazo es mudo: el recordatorio de votar no sonaría si el
    // aviso anterior del partido sigue en la bandeja.
    renotify: true,
    data: { href: copy.href ?? '/' },
  }
  event.waitUntil(self.registration.showNotification(copy.title, options))
})

/** Tocar el aviso abre la pantalla que le corresponde, reusando la pestaña si ya está. */
self.addEventListener('notificationclick', event => {
  event.notification.close()
  const href = (event.notification.data as { href?: string } | undefined)?.href ?? '/'

  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of all) {
      if ('focus' in client) {
        await client.focus()
        await client.navigate(href)
        return
      }
    }
    await self.clients.openWindow(href)
  })())
})
