import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import type {
  NotificationCopyContext,
  NotificationEventRef,
  NotificationMatchRef,
} from '@/utils/notificationCopy'
import type { Database, NotificationData, NotificationKind } from '@/types/database.types'

type Row = Database['public']['Tables']['notifications']['Row']

export interface NotificationItem {
  id: string
  kind: NotificationKind
  data: NotificationData
  matchId: string | null
  eventId: string | null
  readAt: string | null
  createdAt: string
  ctx: NotificationCopyContext
}

/** Cuántos avisos se traen. Más atrás que esto ya es arqueología. */
const LIMIT = 40

/**
 * Los avisos guardados de quien está logueado.
 *
 * Trae la fila más el contexto que necesita el texto (el partido, el evento) y,
 * para los partidos que cerraron, los puntos EN VIVO: guardarlos en la fila los
 * dejaría desfasados de la tabla del partido en cuanto llegaran los votos.
 */
export function useNotifications() {
  const session = useAuthStore(s => s.session)
  const userId = session?.user.id ?? null
  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  // Marcar leído no tiene que esperar al viaje de ida y vuelta.
  const [optimisticRead, setOptimisticRead] = useState(false)

  // Sin sesión no hay nada que traer, y el vacío se deriva más abajo: poner el
  // estado en cero acá haría un setState sincrónico apenas monta el efecto.
  const load = useCallback(async () => {
    if (!userId) return

    const { data } = await supabase
      .from('notifications')
      .select('*')
      // RLS ya lo acota, pero el filtro explícito es el que usa el índice.
      .eq('user_id', userId)
      // Los que el usuario sacó de la campana con un deslizado.
      .is('dismissed_at', null)
      .order('created_at', { ascending: false })
      .limit(LIMIT)
    const rows = (data ?? []) as Row[]

    const matchIds = [...new Set(rows.map(r => r.match_id).filter((v): v is string => !!v))]
    const eventIds = [...new Set(rows.map(r => r.event_id).filter((v): v is string => !!v))]
    const finishedIds = [...new Set(
      rows.filter(r => r.kind === 'match_finished')
        .map(r => r.match_id).filter((v): v is string => !!v),
    )]

    const [matches, events, points] = await Promise.all([
      matchIds.length
        ? supabase.from('matches')
            .select('id, match_date, start_time, location_name').in('id', matchIds)
        : Promise.resolve({ data: [] }),
      eventIds.length
        ? supabase.from('events').select('id, event_name').in('id', eventIds)
        : Promise.resolve({ data: [] }),
      finishedIds.length
        ? supabase.rpc('my_match_points', { p_match_ids: finishedIds })
        : Promise.resolve({ data: [] }),
    ])

    const byMatch = new Map<string, NotificationMatchRef>(
      ((matches.data ?? []) as NotificationMatchRef[]).map(m => [m.id, m]))
    const byEvent = new Map<string, NotificationEventRef>(
      ((events.data ?? []) as NotificationEventRef[]).map(e => [e.id, e]))
    const byPoints = new Map<string, number>(
      ((points.data ?? []) as { match_id: string; points: number }[])
        .map(p => [p.match_id, p.points]))

    setItems(rows.map(r => ({
      id: r.id,
      kind: r.kind,
      data: r.data ?? {},
      matchId: r.match_id,
      eventId: r.event_id,
      readAt: r.read_at,
      createdAt: r.created_at,
      ctx: {
        match: r.match_id ? byMatch.get(r.match_id) ?? null : null,
        event: r.event_id ? byEvent.get(r.event_id) ?? null : null,
        points: r.match_id ? byPoints.get(r.match_id) ?? null : null,
      },
    })))
    setLoading(false)
  }, [userId])

  // `load` solo cambia cuando cambia el usuario, así que la suscripción se
  // rearma exactamente cuando tiene que rearmarse.
  //
  // La regla apunta a los setState sincrónicos; acá el estado se toca recién
  // después de los await, pero el linter no distingue. Es la misma carga
  // inicial + suscripción que ya usan MatchDetailPage y EventDetailPage.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    if (!userId) return

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        () => { load() },
      )
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [load, userId])

  // Sin sesión el hook no muestra nada y no está cargando nada.
  const visible = userId ? items : []
  const unread = optimisticRead ? 0 : visible.filter(n => !n.readAt).length

  /** Se marcan al abrir el panel, no de a uno: leerlos es haberlos visto. */
  const markAllRead = useCallback(async () => {
    if (!userId || items.every(n => n.readAt)) return
    setOptimisticRead(true)
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .is('read_at', null)
    await load()
    setOptimisticRead(false)
  }, [userId, items, load])

  /**
   * Saca avisos de la campana. No los borra: los marca `dismissed_at`.
   *
   * Se van de la lista en el acto y recién después viaja el update; si algo
   * falla, la recarga siguiente los trae de vuelta, que es preferible a dejar
   * la mano esperando el viaje de ida y vuelta.
   */
  const dismiss = useCallback(async (ids: string[]) => {
    if (!userId || ids.length === 0) return
    const gone = new Set(ids)
    setItems(prev => prev.filter(n => !gone.has(n.id)))
    await supabase
      .from('notifications')
      .update({ dismissed_at: new Date().toISOString() })
      .eq('user_id', userId)
      .in('id', ids)
  }, [userId])

  return { items: visible, unread, loading: userId ? loading : false, markAllRead, dismiss, reload: load }
}
