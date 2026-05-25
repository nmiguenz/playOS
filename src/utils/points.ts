import type { Database } from '@/types/database.types'

type Goal = Database['public']['Tables']['goals']['Row']

// Misma fórmula que match_player_points() en supabase/migrations/points_system.sql.
// Si se cambia una, cambiar la otra.
export interface PointsBreakdown {
  asist: number
  resultado: number
  goleador: number
  mvp: number
  penal: number
  total: number
}

export function matchPointsBreakdown(opts: {
  attendanceStatus: string
  team: 'A' | 'B' | null
  winningTeam: 'A' | 'B' | 'draw' | null
  lateCancel: boolean
  isMvp: boolean
  isTopScorer: boolean
}): PointsBreakdown {
  const { attendanceStatus, team, winningTeam, lateCancel, isMvp, isTopScorer } = opts
  let asist = 0, resultado = 0, goleador = 0, mvp = 0, penal = 0

  if (attendanceStatus === 'confirmed') {
    asist = 3
    if (winningTeam && team) {
      if (winningTeam === 'draw') resultado = 1
      else if (winningTeam === team) resultado = 2
    }
    if (isTopScorer) goleador = 1
    if (isMvp) mvp = 1
  } else if (attendanceStatus === 'absent') {
    penal = -3
  } else if (attendanceStatus === 'declined' && lateCancel) {
    penal = -2
  }

  return { asist, resultado, goleador, mvp, penal, total: asist + resultado + goleador + mvp + penal }
}

// Goleadores del partido: jugadores registrados con la máxima cantidad de goles
// (empate de goles => todos). Vacío si nadie convirtió.
export function topScorerUserIds(goals: Goal[]): Set<string> {
  const counts: Record<string, number> = {}
  for (const g of goals) {
    if (!g.scorer_id) continue
    counts[g.scorer_id] = (counts[g.scorer_id] ?? 0) + 1
  }
  const values = Object.values(counts)
  const set = new Set<string>()
  if (values.length === 0) return set
  const max = Math.max(...values)
  if (max > 0) {
    for (const [uid, c] of Object.entries(counts)) if (c === max) set.add(uid)
  }
  return set
}
