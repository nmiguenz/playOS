import { useEffect, useRef, useState } from 'react'
import { startOfMonth, endOfMonth, format } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { isoDate } from '@/utils/formatters'
import type { Database } from '@/types/database.types'

type MatchRow = Database['public']['Tables']['matches']['Row']

export type DayState = 'vas' | 'pendiente' | 'vivo' | 'jugado' | 'otro'

export interface CalendarMatch extends MatchRow {
  /** Estado del usuario en ese partido; null si es de un evento suyo pero no lo invitaron. */
  myStatus: string | null
  eventName: string | null
  confirmedCount: number
  waitlistCount: number
}

// Qué punto se pinta en el día. El orden importa: un partido en vivo manda
// sobre uno pendiente, y este sobre uno ya jugado.
export function dayState(m: CalendarMatch): DayState {
  if (m.status === 'in_progress') return 'vivo'
  if (m.status === 'finished' || m.status === 'cancelled') return 'jugado'
  if (m.myStatus === 'confirmed') return 'vas'
  if (m.myStatus === 'invited' || m.myStatus === 'waitlist') return 'pendiente'
  return 'otro'
}

const PRIORITY: Record<DayState, number> = { vivo: 0, pendiente: 1, vas: 2, otro: 3, jugado: 4 }

export function sortByRelevance(a: CalendarMatch, b: CalendarMatch) {
  return PRIORITY[dayState(a)] - PRIORITY[dayState(b)]
}

/** La clave de un día en el calendario. Es la misma fecha local de todo el resto. */
export const dayKey = isoDate

/**
 * Partidos del mes: los míos (participante) más los de mis eventos activos.
 * Se cachea por mes, así navegar de ida y vuelta entre meses no re-consulta.
 */
export function useMatchCalendar(month: Date) {
  const session = useAuthStore(s => s.session)
  const [byDay, setByDay] = useState<Record<string, CalendarMatch[]>>({})
  const [loading, setLoading] = useState(true)
  const cache = useRef<Map<string, Record<string, CalendarMatch[]>>>(new Map())

  const monthKey = format(month, 'yyyy-MM')

  useEffect(() => {
    const uid = session?.user.id
    if (!uid) return

    const cached = cache.current.get(monthKey)
    if (cached) { setByDay(cached); setLoading(false); return }

    let cancelled = false
    setLoading(true)

    ;(async () => {
      const from = dayKey(startOfMonth(month))
      const to = dayKey(endOfMonth(month))

      // Eventos donde soy miembro activo: sus partidos también entran al calendario.
      const { data: memberships } = await supabase
        .from('event_members')
        .select('event_id, events(event_name)')
        .eq('user_id', uid)
        .eq('status', 'active')

      const eventIds = (memberships ?? []).map(m => m.event_id)
      const eventNames: Record<string, string> = {}
      for (const m of (memberships ?? []) as unknown as { event_id: string; events: { event_name: string } | null }[]) {
        if (m.events) eventNames[m.event_id] = m.events.event_name
      }

      // Partidos del rango: los de mis eventos, o los que yo creé.
      const filters = [`created_by.eq.${uid}`]
      if (eventIds.length > 0) filters.push(`event_id.in.(${eventIds.join(',')})`)

      const [{ data: matchesData }, { data: mineData }] = await Promise.all([
        supabase
          .from('matches')
          .select('*')
          .gte('match_date', from)
          .lte('match_date', to)
          .or(filters.join(',')),
        // Partidos sueltos donde me invitaron (pueden no ser de mis eventos).
        supabase
          .from('match_participants')
          .select('attendance_status, matches!inner(*)')
          .eq('user_id', uid)
          .gte('matches.match_date', from)
          .lte('matches.match_date', to),
      ])

      if (cancelled) return

      const mine = (mineData ?? []) as unknown as { attendance_status: string; matches: MatchRow }[]
      const myStatusByMatch: Record<string, string> = {}
      for (const row of mine) myStatusByMatch[row.matches.id] = row.attendance_status

      const merged = new Map<string, MatchRow>()
      for (const m of (matchesData ?? []) as MatchRow[]) merged.set(m.id, m)
      for (const row of mine) merged.set(row.matches.id, row.matches)

      const ids = [...merged.keys()]
      // Cupos ocupados, para el marcador de cupos.
      const counts: Record<string, { confirmed: number; waitlist: number }> = {}
      if (ids.length > 0) {
        const { data: parts } = await supabase
          .from('match_participants')
          .select('match_id, attendance_status')
          .in('match_id', ids)
        for (const p of (parts ?? [])) {
          const c = counts[p.match_id] ?? (counts[p.match_id] = { confirmed: 0, waitlist: 0 })
          if (p.attendance_status === 'confirmed') c.confirmed++
          else if (p.attendance_status === 'waitlist') c.waitlist++
        }
      }

      const grouped: Record<string, CalendarMatch[]> = {}
      for (const m of merged.values()) {
        const entry: CalendarMatch = {
          ...m,
          myStatus: myStatusByMatch[m.id] ?? null,
          eventName: m.event_id ? eventNames[m.event_id] ?? null : null,
          confirmedCount: counts[m.id]?.confirmed ?? 0,
          waitlistCount: counts[m.id]?.waitlist ?? 0,
        }
        ;(grouped[m.match_date] ??= []).push(entry)
      }
      for (const k in grouped) grouped[k].sort(sortByRelevance)

      if (cancelled) return
      cache.current.set(monthKey, grouped)
      setByDay(grouped)
      setLoading(false)
    })()

    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthKey, session?.user.id])

  return { byDay, loading }
}
