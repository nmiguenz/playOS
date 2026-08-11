import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'

export type PushState =
  /** El navegador no puede: iOS sin instalar, o un navegador viejo. */
  | 'unsupported'
  /** Se puede activar y todavía no está. */
  | 'off'
  /** Andando en este dispositivo. */
  | 'on'
  /** El usuario lo bloqueó: desde la app ya no se puede pedir de nuevo. */
  | 'blocked'

/** La clave pública VAPID viaja al cliente; la privada vive solo en Supabase. */
const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

/** El navegador quiere la clave como Uint8Array, no como base64url. */
function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const raw = atob(padded)
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)))
}

/**
 * Los avisos en este teléfono.
 *
 * La suscripción es POR DISPOSITIVO, no por cuenta: el mismo usuario en el
 * celular y en la compu son dos filas distintas, y el endpoint que da el
 * navegador es lo que las distingue.
 *
 * OJO en iPhone: el push existe solo si la app está instalada en la pantalla de
 * inicio. Sin eso `PushManager` ni aparece, y el hook devuelve 'unsupported' —
 * no es un bug, es cómo funciona iOS.
 */
export function usePush() {
  const session = useAuthStore(s => s.session)
  const userId = session?.user.id ?? null
  const [busy, setBusy] = useState(false)

  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    !!VAPID

  // Lo que se sabe al toque va en el estado inicial; el efecto queda solo para
  // lo que hay que preguntarle al service worker, que es asincrónico.
  const [state, setState] = useState<PushState>(() => {
    if (!supported) return 'unsupported'
    if (Notification.permission === 'denied') return 'blocked'
    return 'off'
  })

  useEffect(() => {
    if (!supported || Notification.permission !== 'granted') return
    let cancelled = false
    navigator.serviceWorker.ready
      .then(reg => reg.pushManager.getSubscription())
      .then(sub => { if (!cancelled && sub) setState('on') })
    return () => { cancelled = true }
  }, [supported])

  /** Tiene que salir de un toque: los navegadores bloquean el pedido automático. */
  const enable = useCallback(async () => {
    if (!supported || !userId || busy) return
    setBusy(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'blocked' : 'off')
        return
      }

      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID!) as BufferSource,
      })

      const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh: string; auth: string } }
      if (!json.endpoint || !json.keys) return

      // Por endpoint: si este mismo teléfono se vuelve a suscribir, se pisa la
      // fila en lugar de duplicarla.
      await supabase.from('push_subscriptions').upsert({
        user_id: userId,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      }, { onConflict: 'endpoint' })

      setState('on')
    } finally {
      setBusy(false)
    }
  }, [supported, userId, busy])

  const disable = useCallback(async () => {
    if (!supported || busy) return
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        await sub.unsubscribe()
      }
      setState('off')
    } finally {
      setBusy(false)
    }
  }, [supported, busy])

  return { state, busy, enable, disable }
}
