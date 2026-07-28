// Armado de equipos equilibrados a partir del historial del evento.
//
// A diferencia de `autoAssign` (formations.ts), que reparte al azar respetando
// posiciones, acá se calcula una "fuerza" por jugador combinando valoración,
// puntos, goles, resultados y asistencia, y se busca la partición que deje
// ambos equipos lo más parejos posible.
//
// IMPORTANTE: todo es determinista (no hay Math.random). El mismo input produce
// el mismo resultado en cualquier dispositivo, que es lo que permite mostrar la
// previa a todos los confirmados sin escribirla en la base.

import { adjustedAttendance } from './attendance'
import { slotPositions, type SlotRole } from './formations'

// ---------------------------------------------------------------------------
// Modelo
// ---------------------------------------------------------------------------

export interface PlayerMetrics {
  // Valoraciones recibidas en partidos finalizados del evento
  ratingEventSum: number
  ratingEventCount: number
  // Fallback global (otros eventos) para quien no tiene datos en este evento
  ratingGlobalAvg: number | null
  ratingGlobalCount: number
  // Puntos: del evento y global
  eventPoints: number | null
  globalPoints: number | null
  goals: number
  played: number // PJ en el evento
  committed: number // confirmed + absent
  wins: number
  draws: number
  losses: number
}

export function emptyMetrics(): PlayerMetrics {
  return {
    ratingEventSum: 0, ratingEventCount: 0,
    ratingGlobalAvg: null, ratingGlobalCount: 0,
    eventPoints: null, globalPoints: null,
    goals: 0, played: 0, committed: 0,
    wins: 0, draws: 0, losses: 0,
  }
}

export interface BalanceWeights {
  rating: number
  points: number
  goals: number
  winRate: number
  attendance: number
}

// Perfil "Equilibrado": ningún factor domina.
export const DEFAULT_WEIGHTS: BalanceWeights = {
  rating: 0.40,
  points: 0.25,
  goals: 0.15,
  winRate: 0.10,
  attendance: 0.10,
}

// Mismo criterio bayesiano que utils/attendance.ts: los de poco historial se
// corren hacia la media del grupo en vez de dominar la tabla con un 1/1.
const SMOOTHING = 3

export type MetricKey = 'rating' | 'points' | 'goals' | 'winRate' | 'attendance'

export const METRIC_LABEL: Record<MetricKey, string> = {
  rating: 'Valoración',
  points: 'Puntos',
  goals: 'Goles',
  winRate: '% victorias',
  attendance: 'Asistencia',
}

// ---------------------------------------------------------------------------
// Métricas crudas por jugador (antes de normalizar contra el grupo)
// ---------------------------------------------------------------------------

// Cada métrica tiene un valor del evento y, para quien no tiene historial acá,
// un respaldo global. No se mezclan en la misma escala: los puntos globales son
// un acumulado de toda la app y compararlos contra "puntos por partido del
// evento" desvirtuaría la distribución. Cada uno se normaliza contra su propio
// grupo y recién ahí se elige cuál usar.
interface MetricValue {
  event: number | null
  global: number | null
}
type RawMetrics = Record<MetricKey, MetricValue>

function rawMetrics(m: PlayerMetrics): RawMetrics {
  const eventRating = m.ratingEventCount > 0 ? m.ratingEventSum / m.ratingEventCount : null
  const globalRating = m.ratingGlobalCount > 0 ? m.ratingGlobalAvg : null

  return {
    rating: { event: eventRating, global: globalRating },
    // Puntos por partido jugado: el acumulado premiaría al que más jugó.
    points: {
      event: m.eventPoints != null && m.played > 0 ? m.eventPoints / m.played : null,
      global: m.globalPoints,
    },
    goals: { event: m.played > 0 ? m.goals / m.played : null, global: null },
    winRate: (() => {
      const decided = m.wins + m.draws + m.losses
      return { event: decided > 0 ? (m.wins + 0.5 * m.draws) / decided : null, global: null }
    })(),
    attendance: { event: m.committed > 0 ? adjustedAttendance(m.played, m.committed) : null, global: null },
  }
}

// Cantidad de evidencia detrás de cada métrica del evento: con poca, el valor
// se suaviza hacia la media del grupo.
function evidence(m: PlayerMetrics): Record<MetricKey, number> {
  return {
    rating: m.ratingEventCount,
    points: m.played,
    goals: m.played,
    winRate: m.wins + m.draws + m.losses,
    attendance: m.committed,
  }
}

// Evidencia del respaldo global.
function globalEvidence(m: PlayerMetrics): Record<MetricKey, number> {
  return { rating: m.ratingGlobalCount, points: 1, goals: 0, winRate: 0, attendance: 0 }
}

// Métricas cuyo respaldo global está en la misma escala que el dato del evento
// (la valoración va de 1 a 5 en los dos casos), así que se puede comparar
// directamente contra el grupo. Los puntos globales son un acumulado de toda la
// app: esos se normalizan aparte.
const SAME_SCALE_GLOBAL: Record<MetricKey, boolean> = {
  rating: true, points: false, goals: false, winRate: false, attendance: false,
}

const METRIC_KEYS: MetricKey[] = ['rating', 'points', 'goals', 'winRate', 'attendance']

// ---------------------------------------------------------------------------
// Normalización contra el grupo de confirmados
// ---------------------------------------------------------------------------

export interface BalancedPlayer {
  id: string // match_participants.id
  position: string // users.general_position
  strength: number // 0..1
  scores: Record<MetricKey, number> // normalizados 0..1, para la UI
}

interface Stat { mean: number; sd: number }

function statsOf(values: number[]): Stat {
  if (values.length === 0) return { mean: 0, sd: 0 }
  const mean = values.reduce((s, v) => s + v, 0) / values.length
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length
  return { mean, sd: Math.sqrt(variance) }
}

// z-score recortado a [-2, 2] y mapeado a [0, 1]. Sin dispersión (todos iguales)
// devuelve 0.5, que es exactamente el "neutro del grupo".
//
// El umbral es relativo y no `sd === 0`: cuando todos tienen el mismo valor, el
// desvío queda en el orden de 1e-16 por redondeo, y dividir por eso convertiría
// ruido de punto flotante en diferencias de nivel inventadas.
function normalize(value: number, stat: Stat): number {
  if (stat.sd < 1e-9 * (Math.abs(stat.mean) + 1)) return 0.5
  const z = Math.max(-2, Math.min(2, (value - stat.mean) / stat.sd))
  return (z + 2) / 4
}

export function buildBalancedPlayers(
  input: { id: string; position: string; metrics: PlayerMetrics }[],
  weights: BalanceWeights = DEFAULT_WEIGHTS,
): BalancedPlayer[] {
  const raws = input.map(p => rawMetrics(p.metrics))
  const evs = input.map(p => evidence(p.metrics))
  const gevs = input.map(p => globalEvidence(p.metrics))

  // Puntaje normalizado por métrica, resuelto en cascada:
  //   1) dato del evento (aunque sea poco, suavizado hacia la media del grupo)
  //   2) dato global, normalizado contra los globales del grupo
  //   3) neutro del grupo (0.5)
  const scoresByPlayer: Record<MetricKey, number>[] = input.map(() => ({} as Record<MetricKey, number>))

  for (const key of METRIC_KEYS) {
    const eventVals = raws.map(r => r[key].event)
    const present = eventVals.filter((v): v is number => v != null)
    const eventMean = present.length > 0 ? present.reduce((s, v) => s + v, 0) / present.length : 0

    // Suavizado bayesiano hacia la media del grupo, según la evidencia.
    const smoothed = eventVals.map((v, i) =>
      v == null ? null : (v * evs[i][key] + eventMean * SMOOTHING) / (evs[i][key] + SMOOTHING),
    )
    const eventStat = statsOf(smoothed.filter((v): v is number => v != null))

    const globalVals = raws.map(r => r[key].global)
    const globalStat = statsOf(globalVals.filter((v): v is number => v != null))

    for (let i = 0; i < input.length; i++) {
      const ev = smoothed[i]
      if (ev != null) { scoresByPlayer[i][key] = normalize(ev, eventStat); continue }
      const gl = globalVals[i]
      if (gl == null) { scoresByPlayer[i][key] = 0.5; continue }
      if (SAME_SCALE_GLOBAL[key] && present.length > 0) {
        // Misma escala: se lo compara contra el grupo del evento, suavizado por
        // la cantidad de votos globales que respaldan el dato.
        const n = gevs[i][key]
        scoresByPlayer[i][key] = normalize((gl * n + eventMean * SMOOTHING) / (n + SMOOTHING), eventStat)
      } else {
        scoresByPlayer[i][key] = normalize(gl, globalStat)
      }
    }
  }

  const totalWeight = METRIC_KEYS.reduce((s, k) => s + weights[k], 0) || 1

  return input.map((p, i) => {
    const scores = scoresByPlayer[i]
    const strength = METRIC_KEYS.reduce((s, k) => s + scores[k] * weights[k], 0) / totalWeight
    return { id: p.id, position: p.position, strength, scores }
  })
}

// ---------------------------------------------------------------------------
// PRNG determinista (para desempates estables, no para aleatoriedad real)
// ---------------------------------------------------------------------------

function hashSeed(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// ---------------------------------------------------------------------------
// Asignación balanceada
// ---------------------------------------------------------------------------

export type Assignment = Record<string, { team: 'A' | 'B'; slot: number }>

function roleOf(position: string): SlotRole {
  if (position === 'goalkeeper') return 'GK'
  if (position === 'defender') return 'DEF'
  if (position === 'forward') return 'FWD'
  return 'MID'
}

// Costo: cuánto se diferencian los equipos. 0 = idénticos.
function cost(
  teamA: BalancedPlayer[],
  teamB: BalancedPlayer[],
  weights: BalanceWeights,
): number {
  if (teamA.length === 0 || teamB.length === 0) return Number.POSITIVE_INFINITY
  const avg = (rows: BalancedPlayer[], key: MetricKey) =>
    rows.reduce((s, p) => s + p.scores[key], 0) / rows.length

  let c = 0
  for (const key of METRIC_KEYS) c += weights[key] * Math.abs(avg(teamA, key) - avg(teamB, key))

  // La suma total también importa: dos equipos con la misma media pero distinta
  // cantidad de jugadores fuertes no son parejos.
  const sum = (rows: BalancedPlayer[]) => rows.reduce((s, p) => s + p.strength, 0)
  c += 0.5 * Math.abs(sum(teamA) / teamA.length - sum(teamB) / teamB.length)

  // Penalización por composición de posiciones despareja.
  const roles: SlotRole[] = ['GK', 'DEF', 'MID', 'FWD']
  for (const r of roles) {
    const na = teamA.filter(p => roleOf(p.position) === r).length
    const nb = teamB.filter(p => roleOf(p.position) === r).length
    const diff = Math.abs(na - nb)
    if (diff > 1) c += 0.05 * (diff - 1)
  }
  return c
}

const MAX_ITER = 200

// Reparte a los jugadores en dos equipos minimizando la diferencia, y los ubica
// en los slots de cada formación respetando el rol.
export function balancedAssign(
  players: BalancedPlayer[],
  rowsA: number[],
  rowsB: number[],
  seed: string,
  weights: BalanceWeights = DEFAULT_WEIGHTS,
): Assignment {
  const sizeA = rowsA.reduce((s, r) => s + r, 0) + 1
  const sizeB = rowsB.reduce((s, r) => s + r, 0) + 1

  // Orden determinista: fuerza desc, y a igualdad un desempate estable por id.
  const jitter = hashSeed(seed)
  const ordered = [...players].sort((a, b) => {
    if (b.strength !== a.strength) return b.strength - a.strength
    const ha = hashSeed(a.id + jitter), hb = hashSeed(b.id + jitter)
    return ha - hb
  })

  // --- 1) Arqueros: uno por equipo antes que nada.
  const keepers = ordered.filter(p => roleOf(p.position) === 'GK')
  const outfield = ordered.filter(p => roleOf(p.position) !== 'GK')
  const teamA: BalancedPlayer[] = []
  const teamB: BalancedPlayer[] = []
  const gkA = keepers[0]
  const gkB = keepers[1]
  if (gkA) teamA.push(gkA)
  if (gkB) teamB.push(gkB)
  // Arqueros de sobra vuelven al pozo de campo.
  const pool = [...keepers.slice(2), ...outfield].sort((a, b) => {
    if (b.strength !== a.strength) return b.strength - a.strength
    return hashSeed(a.id + jitter) - hashSeed(b.id + jitter)
  })

  // --- 2) Snake draft por rol: reparte alternando para no acumular figuras.
  const byRole: Record<SlotRole, BalancedPlayer[]> = { GK: [], DEF: [], MID: [], FWD: [] }
  for (const p of pool) byRole[roleOf(p.position)].push(p)
  let turnA = teamA.length <= teamB.length
  for (const role of ['DEF', 'MID', 'FWD', 'GK'] as SlotRole[]) {
    for (const p of byRole[role]) {
      const aFull = teamA.length >= sizeA
      const bFull = teamB.length >= sizeB
      const toA = aFull ? false : bFull ? true : turnA
      if (toA) teamA.push(p); else teamB.push(p)
      turnA = !turnA
    }
  }

  // --- 3) Búsqueda local: intercambia pares mientras mejore el equilibrio.
  let best = cost(teamA, teamB, weights)
  for (let iter = 0; iter < MAX_ITER; iter++) {
    let bestSwap: { i: number; j: number; c: number } | null = null
    for (let i = 0; i < teamA.length; i++) {
      for (let j = 0; j < teamB.length; j++) {
        // No se intercambia el arquero por un jugador de campo: rompería la
        // restricción de un ARQ por equipo.
        const ra = roleOf(teamA[i].position), rb = roleOf(teamB[j].position)
        if ((ra === 'GK') !== (rb === 'GK')) continue
        const nextA = [...teamA]; const nextB = [...teamB]
        nextA[i] = teamB[j]; nextB[j] = teamA[i]
        const c = cost(nextA, nextB, weights)
        if (c < best - 1e-9 && (!bestSwap || c < bestSwap.c)) bestSwap = { i, j, c }
      }
    }
    if (!bestSwap) break
    const tmp = teamA[bestSwap.i]
    teamA[bestSwap.i] = teamB[bestSwap.j]
    teamB[bestSwap.j] = tmp
    best = bestSwap.c
  }

  // --- 4) Ubicación en la cancha respetando el rol de cada slot.
  const result: Assignment = {}
  placeTeam(teamA, rowsA, 'A', result)
  placeTeam(teamB, rowsB, 'B', result)
  return result
}

// Coloca a los jugadores de un equipo en los slots de su formación: primero el
// que coincide con el rol del slot, y si no queda ninguno, el más cercano.
function placeTeam(team: BalancedPlayer[], rows: number[], side: 'A' | 'B', out: Assignment) {
  const slots = slotPositions(rows, side)
  const remaining = [...team]
  const near: Record<SlotRole, SlotRole[]> = {
    GK: ['GK', 'DEF', 'MID', 'FWD'],
    DEF: ['DEF', 'MID', 'GK', 'FWD'],
    MID: ['MID', 'DEF', 'FWD', 'GK'],
    FWD: ['FWD', 'MID', 'DEF', 'GK'],
  }
  for (const slot of slots) {
    let pick = -1
    for (const role of near[slot.role]) {
      pick = remaining.findIndex(p => roleOf(p.position) === role)
      if (pick >= 0) break
    }
    if (pick < 0) continue
    const [player] = remaining.splice(pick, 1)
    out[player.id] = { team: side, slot: slot.index }
  }
  // Sobrantes (más jugadores que slots): quedan sin ubicar en la cancha.
  remaining.forEach((p, i) => { out[p.id] = { team: side, slot: slots.length + i } })
}

// ---------------------------------------------------------------------------
// Resumen para la UI
// ---------------------------------------------------------------------------

export interface BalanceMetricRow {
  key: MetricKey
  label: string
  a: number
  b: number
  diff: number
}

export interface BalanceSummary {
  byMetric: BalanceMetricRow[]
  balancePct: number // 100 = equipos idénticos
}

export function teamBalanceSummary(
  teamA: BalancedPlayer[],
  teamB: BalancedPlayer[],
  weights: BalanceWeights = DEFAULT_WEIGHTS,
): BalanceSummary {
  if (teamA.length === 0 || teamB.length === 0) {
    return { byMetric: [], balancePct: 100 }
  }
  const avg = (rows: BalancedPlayer[], key: MetricKey) =>
    rows.reduce((s, p) => s + p.scores[key], 0) / rows.length

  const byMetric = METRIC_KEYS.map(key => {
    const a = avg(teamA, key), b = avg(teamB, key)
    return { key, label: METRIC_LABEL[key], a, b, diff: Math.abs(a - b) }
  })

  const totalWeight = METRIC_KEYS.reduce((s, k) => s + weights[k], 0) || 1
  const weightedDiff = byMetric.reduce((s, m) => s + m.diff * weights[m.key], 0) / totalWeight
  // Una diferencia de 0.5 en la escala normalizada ya es un desbalance grave.
  const balancePct = Math.max(0, Math.min(100, Math.round((1 - weightedDiff / 0.5) * 100)))

  return { byMetric, balancePct }
}
