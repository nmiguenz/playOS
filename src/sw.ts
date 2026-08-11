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
  if (!event.data) return

  let payload: PushPayload
  try {
    payload = event.data.json() as PushPayload
  } catch {
    return
  }

  const copy = notificationCopy(payload.kind, payload.data ?? {}, {
    match: payload.match,
    event: payload.event,
  })

  event.waitUntil(
    self.registration.showNotification(copy.title, {
      body: copy.detail ?? undefined,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      // Los avisos del mismo partido se reemplazan entre sí en vez de apilarse.
      tag: payload.matchId ?? payload.eventId ?? payload.kind,
      data: { href: copy.href ?? '/' },
    }),
  )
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
