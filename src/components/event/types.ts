export interface EventStandings {
  participationMap: Record<string, { played: number; invited: number }>
  ratingMap: Record<string, { sum: number; count: number }>
  resultsMap: Record<string, { g: number; e: number; p: number }>
}

export interface EventSummary {
  finishedCount: number
  goalsTotal: number
  avgGoals: number | null
  winA: number
  winDraw: number
  winB: number
  // Goleadores del evento (user_id → cantidad), ordenado desc
  topScorers: { user_id: string; goals: number }[]
}

/** `portada` no es una pestaña: es la pantalla del evento. */
export type EventTab = 'portada' | 'partidos' | 'posiciones'
