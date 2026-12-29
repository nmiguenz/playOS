export interface TimedGoal {
  team: 'A' | 'B'
  minute: number | null
  created_at?: string
}

export interface KeyMoment {
  /** Posición del gol en la lista ordenada. */
  index: number
  minute: number
  team: 'A' | 'B'
  /** Marcador después del gol. */
  a: number
  b: number
  kind: 'lead' | 'comeback' | 'level'
  /** Remontadas: el peor marcador del que se volvió. */
  from?: { a: number; b: number }
}

/** Desde cuántos goles abajo dar vuelta un partido es una remontada. */
const COMEBACK_DEFICIT = 2

/** Los goles con minuto, en el orden en que pasaron. */
export function orderedGoals<T extends TimedGoal>(goals: T[]): (T & { minute: number })[] {
  return goals
    .filter((g): g is T & { minute: number } => g.minute != null)
    .sort((x, y) => x.minute - y.minute || (x.created_at ?? '').localeCompare(y.created_at ?? ''))
}

/**
 * Los goles que cambiaron la historia del partido: pasar al frente cuando antes
 * ganaba el otro, y volver de dos o más abajo. El primer gol no cuenta: no le
 * sacó la ventaja a nadie. Un empate solo entra si vino de una desventaja así y
 * el partido terminó igualado; si no, lo que importa es lo que pasó después.
 */
export function keyMoments(goals: TimedGoal[]): KeyMoment[] {
  const ordered = orderedGoals(goals)
  const moments: KeyMoment[] = []
  let a = 0, b = 0
  let leader: 'A' | 'B' | null = null
  // El peor marcador de cada equipo desde la última vez que estuvo adelante.
  let worst: Record<'A' | 'B', { gap: number; a: number; b: number }> = {
    A: { gap: 0, a: 0, b: 0 }, B: { gap: 0, a: 0, b: 0 },
  }

  ordered.forEach((g, index) => {
    if (g.team === 'A') a++; else b++
    const base = { index, minute: g.minute, team: g.team, a, b }
    const behind = worst[g.team]
    const from = { a: behind.a, b: behind.b }

    if (a === b) {
      if (index === ordered.length - 1 && behind.gap >= COMEBACK_DEFICIT) {
        moments.push({ ...base, kind: 'level', from })
      }
      return
    }

    const ahead = a > b ? 'A' : 'B'
    if (leader && ahead !== leader) {
      moments.push(behind.gap >= COMEBACK_DEFICIT
        ? { ...base, kind: 'comeback', from }
        : { ...base, kind: 'lead' })
    }
    leader = ahead
    const trailing = ahead === 'A' ? 'B' : 'A'
    const gap = Math.abs(a - b)
    worst = {
      ...worst,
      [ahead]: { gap: 0, a, b },
      [trailing]: gap > worst[trailing].gap ? { gap, a, b } : worst[trailing],
    }
  })
  return moments
}

/**
 * Dónde va cada punto, en % del eje. Respeta el minuto, pero separa los que se
 * pisarían; si son demasiados para el ancho, quedan repartidos parejo.
 */
export function spreadPositions(minutes: number[], total: number, minGap = 4.5): number[] {
  const n = minutes.length
  if (n < 2) return minutes.map(m => (m / total) * 100)
  const gap = Math.min(minGap, 100 / (n - 1))
  const pos = minutes.map(m => Math.min(100, Math.max(0, (m / total) * 100)))
  for (let i = 1; i < n; i++) pos[i] = Math.max(pos[i], pos[i - 1] + gap)
  // Lo que se pasó del final empuja para atrás.
  pos[n - 1] = Math.min(100, pos[n - 1])
  for (let i = n - 2; i >= 0; i--) pos[i] = Math.min(pos[i], pos[i + 1] - gap)
  return pos.map(p => Math.max(0, p))
}
