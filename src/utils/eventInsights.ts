import { supabase } from '@/lib/supabase'

export interface InsightScorer {
  user_id: string
  goals: number
}

export interface InsightFigura {
  user_id: string
  avg: number
  votes: number
}

export interface InsightLastResult {
  match_id: string
  match_date: string
  winning_team: 'A' | 'B' | 'draw' | null
}

export interface InsightRecord {
  g: number
  e: number
  p: number
}

export interface InsightGlobal {
  ratingAvg: number | null
  ratingCount: number
}

export interface EventInsights {
  totalFinishedMatches: number
  avgGoalsPerMatch: number | null
  scorers: InsightScorer[]
  figuras: InsightFigura[]
  lastResults: InsightLastResult[]
  // Mapa de rating-avg por jugador en partidos finalizados del evento
  ratingAvgByUser: Record<string, number>
  // Cantidad de votos recibidos (evidencia para el suavizado del balance)
  ratingCountByUser: Record<string, number>
  // Puntos del evento por jugador (para Balance / Cara a cara)
  eventPointsByUser: Record<string, number>
  // Goles por jugador en el historial del evento
  goalsByUser: Record<string, number>
  // PJ y partidos comprometidos (confirmed + absent) en el evento
  playedByUser: Record<string, number>
  committedByUser: Record<string, number>
  // Ganados / empatados / perdidos por jugador
  recordByUser: Record<string, InsightRecord>
  // Rating global (otros eventos), solo para quien no tiene votos en este evento
  globalByUser: Record<string, InsightGlobal>
}

const MIN_VOTES_FIGURA = 3

// Carga todas las estadísticas necesarias para la sección "La previa" en el
// detalle de un partido de evento (status created/full, con confirmados).
export async function loadEventInsights(
  eventId: string,
  confirmedUserIds: string[],
): Promise<EventInsights> {
  // 1) Partidos finalizados del evento
  const { data: finishedMatches } = await supabase
    .from('matches')
    .select('id, winning_team, match_date')
    .eq('event_id', eventId)
    .eq('status', 'finished')
    .order('match_date', { ascending: false })

  const matches = finishedMatches ?? []
  const matchIds = matches.map(m => m.id)

  if (matchIds.length === 0 || confirmedUserIds.length === 0) {
    return {
      totalFinishedMatches: matches.length,
      avgGoalsPerMatch: null,
      scorers: [],
      figuras: [],
      lastResults: [],
      ratingAvgByUser: {},
      ratingCountByUser: {},
      eventPointsByUser: {},
      goalsByUser: {},
      playedByUser: {},
      committedByUser: {},
      recordByUser: {},
      globalByUser: {},
    }
  }

  const confirmedSet = new Set(confirmedUserIds)

  // 2) En paralelo: goles, ratings, puntos del evento, participación
  const [
    { data: goalsData },
    { data: ratingsData },
    { data: pointsData },
    { data: participationData },
  ] = await Promise.all([
    supabase.from('goals').select('scorer_id, match_id').in('match_id', matchIds),
    supabase.from('player_ratings').select('rated_user_id, rating, match_id').in('match_id', matchIds),
    supabase
      .from('event_members')
      .select('user_id, points')
      .eq('event_id', eventId)
      .in('user_id', confirmedUserIds),
    // PJ, comprometidos y G/E/P: mismo patrón que EventDetailPage (se saltean
    // las filas con datos eliminados).
    supabase
      .from('match_participants')
      .select('user_id, attendance_status, team, data_removed, match_id, matches(winning_team)')
      .in('match_id', matchIds)
      .in('attendance_status', ['confirmed', 'absent']),
  ])

  // 3) Goles totales y top goleadores entre confirmados
  const allGoals = goalsData ?? []
  const totalGoals = allGoals.length
  const goalsByScorer: Record<string, number> = {}
  for (const g of allGoals) {
    if (!g.scorer_id || !confirmedSet.has(g.scorer_id)) continue
    goalsByScorer[g.scorer_id] = (goalsByScorer[g.scorer_id] ?? 0) + 1
  }
  const scorers = Object.entries(goalsByScorer)
    .map(([user_id, goals]) => ({ user_id, goals }))
    .sort((a, b) => b.goals - a.goals)

  // 4) Figuras entre confirmados (avg rating, min votos)
  const ratingSum: Record<string, number> = {}
  const ratingCnt: Record<string, number> = {}
  for (const r of (ratingsData ?? [])) {
    if (!r.rated_user_id || !confirmedSet.has(r.rated_user_id)) continue
    ratingSum[r.rated_user_id] = (ratingSum[r.rated_user_id] ?? 0) + r.rating
    ratingCnt[r.rated_user_id] = (ratingCnt[r.rated_user_id] ?? 0) + 1
  }
  const ratingAvgByUser: Record<string, number> = {}
  for (const uid in ratingSum) {
    ratingAvgByUser[uid] = ratingSum[uid] / ratingCnt[uid]
  }
  const figuras = Object.entries(ratingAvgByUser)
    .filter(([uid]) => (ratingCnt[uid] ?? 0) >= MIN_VOTES_FIGURA)
    .map(([user_id, avg]) => ({ user_id, avg, votes: ratingCnt[user_id] }))
    .sort((a, b) => b.avg - a.avg)

  // 5) Últimos 5 resultados del evento
  const lastResults: InsightLastResult[] = matches.slice(0, 5).map(m => ({
    match_id: m.id,
    match_date: m.match_date,
    winning_team: m.winning_team as 'A' | 'B' | 'draw' | null,
  }))

  // 6) Puntos del evento por jugador
  const eventPointsByUser: Record<string, number> = {}
  for (const row of (pointsData ?? [])) {
    eventPointsByUser[row.user_id] = row.points ?? 0
  }

  // 7) Participación: PJ, comprometidos y G/E/P (para el balance de equipos)
  type ParticipationRow = {
    user_id: string | null
    attendance_status: string
    team: 'A' | 'B' | null
    data_removed: boolean
    matches: { winning_team: 'A' | 'B' | 'draw' | null } | null
  }
  const playedByUser: Record<string, number> = {}
  const committedByUser: Record<string, number> = {}
  const recordByUser: Record<string, InsightRecord> = {}
  for (const row of ((participationData ?? []) as unknown as ParticipationRow[])) {
    const uid = row.user_id
    if (!uid || row.data_removed || !confirmedSet.has(uid)) continue
    committedByUser[uid] = (committedByUser[uid] ?? 0) + 1
    if (row.attendance_status === 'confirmed') playedByUser[uid] = (playedByUser[uid] ?? 0) + 1
    const wt = row.matches?.winning_team
    if (wt && row.team) {
      if (!recordByUser[uid]) recordByUser[uid] = { g: 0, e: 0, p: 0 }
      if (wt === 'draw') recordByUser[uid].e++
      else if (wt === row.team) recordByUser[uid].g++
      else recordByUser[uid].p++
    }
  }

  // 8) Fallback global: solo para confirmados sin votos en este evento.
  const globalByUser: Record<string, InsightGlobal> = {}
  const withoutEventRating = confirmedUserIds.filter(uid => (ratingCnt[uid] ?? 0) === 0)
  if (withoutEventRating.length > 0) {
    const { data: globalRatings } = await supabase
      .from('player_ratings')
      .select('rated_user_id, rating')
      .in('rated_user_id', withoutEventRating)
    const gSum: Record<string, number> = {}
    const gCnt: Record<string, number> = {}
    for (const r of (globalRatings ?? [])) {
      if (!r.rated_user_id) continue
      gSum[r.rated_user_id] = (gSum[r.rated_user_id] ?? 0) + r.rating
      gCnt[r.rated_user_id] = (gCnt[r.rated_user_id] ?? 0) + 1
    }
    for (const uid of withoutEventRating) {
      const count = gCnt[uid] ?? 0
      globalByUser[uid] = { ratingAvg: count > 0 ? gSum[uid] / count : null, ratingCount: count }
    }
  }

  return {
    totalFinishedMatches: matches.length,
    avgGoalsPerMatch: matches.length > 0 ? totalGoals / matches.length : null,
    scorers,
    figuras,
    lastResults,
    ratingAvgByUser,
    ratingCountByUser: ratingCnt,
    eventPointsByUser,
    goalsByUser: goalsByScorer,
    playedByUser,
    committedByUser,
    recordByUser,
    globalByUser,
  }
}
