import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { requiredPlayers } from '@/utils/matchStats'
import { isoDate } from '@/utils/formatters'
import { addDismissed, readDismissed } from '@/utils/dismissedPending'
import type { Database } from '@/types/database.types'

type Match = Database['public']['Tables']['matches']['Row']
type Event = Database['public']['Tables']['events']['Row']
type Participant = Database['public']['Tables']['match_participants']['Row']

/**
 * Las ALERTAS: lo que te está esperando.
 *
 * A diferencia de los avisos, esto NO se guarda en ninguna tabla. Se deriva del
 * estado real cada vez. Si se guardara, todos los caminos que cambian ese
 * estado —el botón "Voy" de la Home, el detalle del partido, el panel del
 * admin, recompute_invitations, la promoción desde la espera— tendrían que
 * acordarse de resolver la fila, y alcanza con que uno se olvide para que la
 * campana mienta. Derivado no puede quedar viejo.
 *
 * La Home y la campana leen esto mismo: una sola definición de qué es un
 * pendiente.
 */

export type PendingAction =
  /** Te invitaron y no dijiste ni que sí ni que no. */
  | { kind: 'respond_match'; id: string; match: Match; participantId: string; userId: string | null }
  /** Te invitaron a un evento. */
  | { kind: 'event_invite'; id: string; memberId: string; event: Event }
  /** Jugaste, la votación sigue abierta y no votaste. */
  | { kind: 'rate_match'; id: string; match: Match }
  /** Un partido tuyo ya pasó y sigue abierto: falta decir si se jugó. */
  | { kind: 'admin_unclosed'; id: string; match: Match }
  /** Se viene el partido y no llega al mínimo. */
  | { kind: 'admin_low_players'; id: string; match: Match; confirmed: number; required: number }
  /** Se viene el partido y los equipos siguen sin confirmar. */
  | { kind: 'admin_teams'; id: string; match: Match }

/**
 * Cuáles se pueden sacar de la campana con un deslizado.
 *
 * Solo las vencidas, o sea las que miran al pasado: el partido ya se jugó y lo
 * único que queda es un trámite (votar, cerrarlo). Si alguien no lo va a hacer,
 * la alerta se queda ahí para siempre porque el estado no cambia solo.
 *
 * Las que miran al futuro —te falta responder, te invitaron, faltan jugadores,
 * faltan los equipos— NO se pueden descartar: se derivan del estado y volverían
 * en el próximo render, que se lee como que el borrado no funcionó. Esas se
 * resuelven resolviéndolas.
 */
export function isDismissablePending(a: PendingAction): boolean {
  return a.kind === 'rate_match' || a.kind === 'admin_unclosed'
}

/** Cuánto antes del partido empiezan a molestar las alertas de admin. */
const ADMIN_WINDOW_HOURS = 48

function hoursUntil(match: Pick<Match, 'match_date' | 'start_time'>): number {
  const start = new Date(`${match.match_date}T${match.start_time}`)
  return (start.getTime() - Date.now()) / 3_600_000
}

export function usePendingActions() {
  const session = useAuthStore(s => s.session)
  const userId = session?.user.id ?? null
  const [actions, setActions] = useState<PendingAction[]>([])
  const [loading, setLoading] = useState(true)

  // Sin sesión no hay nada que derivar, y el vacío se resuelve más abajo: poner
  // el estado en cero acá haría un setState sincrónico apenas monta el efecto.
  const load = useCallback(async () => {
    if (!userId) return
    const today = isoDate()

    const [mine, invites, adminOf] = await Promise.all([
      supabase.from('match_participants')
        .select('*, matches(*)')
        .eq('user_id', userId)
        .in('attendance_status', ['invited', 'confirmed'])
        .order('created_at', { ascending: false })
        .limit(60),
      supabase.from('event_members')
        .select('*, events(*)')
        .eq('user_id', userId)
        .eq('status', 'invited'),
      supabase.from('event_members')
        .select('event_id')
        .eq('user_id', userId)
        .eq('role', 'admin')
        .eq('status', 'active'),
    ])

    const rows = (mine.data ?? []) as unknown as (Participant & { matches: Match })[]
    const out: PendingAction[] = []

    // ── Te falta responder ────────────────────────────────────────────────
    for (const r of rows) {
      const m = r.matches
      if (!m || r.attendance_status !== 'invited') continue
      if (m.match_date < today) continue
      if (m.status !== 'created' && m.status !== 'full') continue
      out.push({ kind: 'respond_match', id: `respond:${r.id}`, match: m, participantId: r.id, userId: r.user_id })
    }

    // ── Te invitaron a un evento ──────────────────────────────────────────
    for (const inv of ((invites.data ?? []) as unknown as { id: string; events: Event }[])) {
      if (!inv.events) continue
      out.push({ kind: 'event_invite', id: `event:${inv.id}`, memberId: inv.id, event: inv.events })
    }

    // ── Podés valorar ─────────────────────────────────────────────────────
    // Solo los que jugué, con la ventana de votación abierta y sin haber votado.
    const finished = rows
      .filter(r => r.attendance_status === 'confirmed' && r.matches?.status === 'finished')
      .map(r => r.matches)
      .filter(m => {
        if (!m.finished_at) return false
        const closes = new Date(m.finished_at).getTime() + (m.voting_window_hours ?? 24) * 3_600_000
        return closes > Date.now()
      })
    if (finished.length > 0) {
      const { data: voted } = await supabase
        .from('player_ratings')
        .select('match_id')
        .eq('rater_id', userId)
        .in('match_id', finished.map(m => m.id))
      const already = new Set((voted ?? []).map(v => v.match_id))
      for (const m of finished) {
        if (already.has(m.id)) continue
        out.push({ kind: 'rate_match', id: `rate:${m.id}`, match: m })
      }
    }

    // ── Las de admin ──────────────────────────────────────────────────────
    // Un partido lo manejan el que lo creó y los admin de su evento; hasta
    // ahora la Home solo miraba los creados por uno.
    const adminEventIds = ((adminOf.data ?? []) as { event_id: string }[]).map(e => e.event_id)
    const openFilters = [`created_by.eq.${userId}`]
    if (adminEventIds.length > 0) openFilters.push(`event_id.in.(${adminEventIds.join(',')})`)

    // Pasados y próximos por separado: pedirlos juntos con un límite dejaba a
    // los sin cerrar fuera de la página en cuanto había varios partidos armados.
    const [pastRes, nextRes] = await Promise.all([
      supabase.from('matches').select('*')
        .in('status', ['created', 'full']).or(openFilters.join(','))
        .lt('match_date', today)
        .order('match_date', { ascending: false }).limit(10),
      supabase.from('matches').select('*')
        .in('status', ['created', 'full']).or(openFilters.join(','))
        .gte('match_date', today)
        .order('match_date', { ascending: true }).limit(20),
    ])

    for (const m of ((pastRes.data ?? []) as Match[])) {
      out.push({ kind: 'admin_unclosed', id: `unclosed:${m.id}`, match: m })
    }

    const soon = ((nextRes.data ?? []) as Match[]).filter(m => {
      const h = hoursUntil(m)
      return h >= 0 && h <= ADMIN_WINDOW_HOURS
    })

    // Los cupos de los que están por jugarse, en una sola consulta.
    const confirmedByMatch = new Map<string, number>()
    if (soon.length > 0) {
      const { data: parts } = await supabase
        .from('match_participants')
        .select('match_id')
        .in('match_id', soon.map(m => m.id))
        .eq('attendance_status', 'confirmed')
      for (const p of (parts ?? []) as { match_id: string }[]) {
        confirmedByMatch.set(p.match_id, (confirmedByMatch.get(p.match_id) ?? 0) + 1)
      }
    }

    for (const m of soon) {
      const confirmed = confirmedByMatch.get(m.id) ?? 0
      const required = requiredPlayers(m)
      if (confirmed < required) {
        out.push({ kind: 'admin_low_players', id: `low:${m.id}`, match: m, confirmed, required })
      } else if (!m.teams_confirmed_at) {
        // Con la gente justa ya se pueden armar; con menos, todavía no tiene sentido.
        out.push({ kind: 'admin_teams', id: `teams:${m.id}`, match: m })
      }
    }

    // Los que el usuario ya sacó de la campana. Se filtra acá y no en el panel
    // para que el número de la campana baje junto con la lista.
    const dismissed = readDismissed(userId)
    setActions(dismissed.size > 0 ? out.filter(a => !dismissed.has(a.id)) : out)
    setLoading(false)
  }, [userId])

  // `load` solo cambia cuando cambia el usuario; el caso sin sesión lo resuelve
  // la propia función. El estado se toca recién después de los await, pero el
  // linter no distingue: es la carga inicial de siempre.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  /** Saca un pendiente vencido de la campana. Ver utils/dismissedPending. */
  const dismiss = useCallback((id: string) => {
    addDismissed(userId, id)
    setActions(prev => prev.filter(a => a.id !== id))
  }, [userId])

  // Sin sesión el hook no muestra nada y no está cargando nada.
  const visible = userId ? actions : []
  return { actions: visible, count: visible.length, loading: userId ? loading : false, dismiss, reload: load }
}
