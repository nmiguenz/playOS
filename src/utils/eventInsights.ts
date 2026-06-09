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

export interface EventInsights {
  totalFinishedMatches: number
  avgGoalsPerMatch: number | null
  scorers: InsightScorer[]
  figuras: InsightFigura[]
  lastResults: InsightLastResult[]
  // Mapa de rating-avg por jugador en partidos finalizados del evento
  ratingAvgByUser: Record<string, number>
  // Puntos del evento por jugador (para Balance / Cara a cara)
  eventPointsByUser: Record<string, number>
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
      totalFinishedMatches: 0,
      avgGoalsPerMatch: null,
      scorers: [],
      figuras: [],
      lastResults: [],
      ratingAvgByUser: {},
      eventPointsByUser: {},
    }
  }

  const confirmedSet = new Set(confirmedUserIds)

  // 2) En paralelo: goles, ratings, puntos del evento
  const [
    { data: goalsData },
    { data: ratingsData },
    { data: pointsData },
  ] = await Promise.all([
    supabase.from('goals').select('scorer_id, match_id').in('match_id', matchIds),
    supabase.from('player_ratings').select('rated_user_id, rating, match_id').in('match_id', matchIds),
    supabase
      .from('event_members')
      .select('user_id, points')
      .eq('event_id', eventId)
      .in('user_id', confirmedUserIds),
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

  return {
    totalFinishedMatches: matches.length,
    avgGoalsPerMatch: matches.length > 0 ? totalGoals / matches.length : null,
    scorers,
    figuras,
    lastResults,
    ratingAvgByUser,
    eventPointsByUser,
  }
}
