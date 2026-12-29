import type { MatchParticipantWithUser } from '@/types/app.types'
import type { Database } from '@/types/database.types'
import { participantFullName, isGuest } from './participants'

type Goal = Database['public']['Tables']['goals']['Row']
export type RatingRow = { rater_id: string; rated_user_id: string; rating: number; created_at?: string }

// Registered, confirmed participants — the only people who can vote AND be rated.
export function rateableParticipants(confirmed: MatchParticipantWithUser[]): MatchParticipantWithUser[] {
  return confirmed.filter(p => !isGuest(p) && p.user_id)
}

export function eligibleVoterCount(confirmed: MatchParticipantWithUser[]): number {
  return rateableParticipants(confirmed).length
}

export function votersCount(rows: RatingRow[]): number {
  return new Set(rows.map(r => r.rater_id)).size
}

// La figura y las notas por jugador se revelan cuando votó MÁS del quórum de
// los habilitados. El quórum sale del partido (`mvp_quorum_pct`); por defecto,
// la mitad. Mismo criterio que match_player_points() en el SQL.
export function ratingsRevealed(rows: RatingRow[], eligible: number, quorumPct = 50): boolean {
  if (eligible <= 0) return false
  return votersCount(rows) / eligible > quorumPct / 100
}

/**
 * Cuántos votos faltan para que se revele la figura. 0 = ya está revelada.
 *
 * Se deriva del mismo `>` estricto que `ratingsRevealed` y no de una cuenta
 * aparte: con la mitad justa NO alcanza, así que el primer voto que revela es
 * el que pasa el quórum, no el que lo iguala.
 */
export function votesToReveal(votedCount: number, eligible: number, quorumPct = 50): number {
  if (eligible <= 0) return 0
  const needed = Math.floor((eligible * quorumPct) / 100) + 1
  return Math.max(0, needed - votedCount)
}

/**
 * Cuántos confirmados hacen falta para que el partido se juegue.
 *
 * `min_players` en null significa "el 80% de los cupos", que era la regla fija
 * de antes. Vive acá porque la fórmula estaba repetida en cuatro lugares y en
 * uno de ellos sin redondear, así que el mismo partido daba dos mínimos.
 */
export function requiredPlayers(match: { min_players: number | null; total_slots: number }): number {
  return match.min_players ?? Math.ceil(match.total_slots * 0.8)
}

/**
 * El resultado cargado a mano al finalizar (`matches.final_score`, tipo "11-8").
 *
 * Manda sobre el conteo de goles: si el partido se jugó sin cargar los goles en
 * vivo, los goles son cero pero el resultado escrito es el de verdad.
 */
export function parseFinalScore(final: string | null): { a: number; b: number } | null {
  if (!final) return null
  const m = final.match(/^\s*(\d+)\s*-\s*(\d+)\s*$/)
  if (!m) return null
  return { a: Number(m[1]), b: Number(m[2]) }
}

/** Quién ganó según el resultado, para no dejarlo desincronizado a mano. */
export function winnerFromScore(final: string | null): 'A' | 'B' | 'draw' | null {
  const s = parseFinalScore(final)
  if (!s) return null
  return s.a > s.b ? 'A' : s.b > s.a ? 'B' : 'draw'
}

export function averageByPlayer(rows: RatingRow[]): Record<string, { avg: number; count: number }> {
  const sum: Record<string, number> = {}
  const cnt: Record<string, number> = {}
  for (const r of rows) {
    sum[r.rated_user_id] = (sum[r.rated_user_id] ?? 0) + r.rating
    cnt[r.rated_user_id] = (cnt[r.rated_user_id] ?? 0) + 1
  }
  const out: Record<string, { avg: number; count: number }> = {}
  for (const uid in sum) out[uid] = { avg: sum[uid] / cnt[uid], count: cnt[uid] }
  return out
}

// MVP = highest average; tie-break by more votes, then name.
export function computeMvp(
  rows: RatingRow[],
  confirmed: MatchParticipantWithUser[],
): { participant: MatchParticipantWithUser; avg: number; count: number } | null {
  const avgs = averageByPlayer(rows)
  let best: { participant: MatchParticipantWithUser; avg: number; count: number } | null = null
  for (const p of rateableParticipants(confirmed)) {
    const a = avgs[p.user_id!]
    if (!a) continue
    const better =
      !best ||
      a.avg > best.avg ||
      (a.avg === best.avg && a.count > best.count) ||
      (a.avg === best.avg && a.count === best.count &&
        participantFullName(p).localeCompare(participantFullName(best.participant)) < 0)
    if (better) best = { participant: p, avg: a.avg, count: a.count }
  }
  return best
}

// Todos los MVP: jugadores rateables cuyo promedio (redondeado a 3) iguala el máximo.
// Empate => varios co-MVP. Sin desempate por votos ni goles (justo para el arquero).
export function computeMvps(
  rows: RatingRow[],
  confirmed: MatchParticipantWithUser[],
): { participant: MatchParticipantWithUser; avg: number; count: number }[] {
  const avgs = averageByPlayer(rows)
  const round3 = (n: number) => Math.round(n * 1000) / 1000
  const entries = rateableParticipants(confirmed)
    .map(p => ({ participant: p, a: avgs[p.user_id!] }))
    .filter((e): e is { participant: MatchParticipantWithUser; a: { avg: number; count: number } } => !!e.a)
  if (entries.length === 0) return []
  const max = Math.max(...entries.map(e => round3(e.a.avg)))
  return entries
    .filter(e => round3(e.a.avg) === max)
    .map(e => ({ participant: e.participant, avg: e.a.avg, count: e.a.count }))
}

export interface ScorerLine {
  key: string
  name: string
  team: 'A' | 'B'
  count: number
  minutes: number[]
  participant: MatchParticipantWithUser | null
}

// Top scorers from goals (registered by scorer_id, guests by scorer_name), descending by count.
export function topScorers(goals: Goal[], participants: MatchParticipantWithUser[]): ScorerLine[] {
  const byKey: Record<string, ScorerLine> = {}
  for (const g of goals) {
    const p = g.scorer_id
      ? participants.find(pp => pp.user_id === g.scorer_id)
      : (g.scorer_name ? participants.find(pp => !pp.user_id && pp.guest_name === g.scorer_name) : undefined)
    const key = g.scorer_id ?? (g.scorer_name ? `guest:${g.scorer_name}` : `team:${g.team}`)
    const name = p ? participantFullName(p) : (g.scorer_name ?? 'Gol en contra / equipo')
    if (!byKey[key]) byKey[key] = { key, name, team: g.team, count: 0, minutes: [], participant: p ?? null }
    byKey[key].count++
    if (g.minute != null) byKey[key].minutes.push(g.minute)
  }
  return Object.values(byKey)
    .map(s => ({ ...s, minutes: [...s.minutes].sort((a, b) => a - b) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/** Goles por fila de participante: registrados por user_id, invitados por nombre. */
export function goalsPerParticipant(goals: Goal[], participants: MatchParticipantWithUser[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const g of goals) {
    const p = g.scorer_id
      ? participants.find(pp => pp.user_id === g.scorer_id)
      : (g.scorer_name ? participants.find(pp => !pp.user_id && pp.guest_name === g.scorer_name) : undefined)
    if (p) out[p.id] = (out[p.id] ?? 0) + 1
  }
  return out
}

// Largest goal lead reached by either side during the match.
export function maxLead(goals: Goal[]): number {
  const ordered = [...goals].sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0) || (a.created_at < b.created_at ? -1 : 1))
  let a = 0, b = 0, max = 0
  for (const g of ordered) {
    if (g.team === 'A') a++; else b++
    max = Math.max(max, Math.abs(a - b))
  }
  return max
}
