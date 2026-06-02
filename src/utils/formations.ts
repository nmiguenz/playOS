export type SlotRole = 'GK' | 'DEF' | 'MID' | 'FWD'

export interface Slot {
  index: number
  role: SlotRole
  x: number // 0-100, horizontal
  y: number // 0-100, vertical across the full pitch
}

// Las formaciones siempre tienen 3 filas: Defensores - Mediocampistas - Delanteros.
// Por eso ya no hace falta una lista curada: se generan dinámicamente todas las
// combinaciones válidas (a-b-c con a,b,c >= 1) según la cantidad de jugadores de
// campo en cada equipo. Ver generateFormations() y formationOptions().

export const FOOTBALL_TYPE_LABEL: Record<number, string> = {
  5: 'Fútbol 5',
  7: 'Fútbol 7',
  9: 'Fútbol 9',
  11: 'Fútbol 11',
}

export function teamName(team: 'A' | 'B', a: string | null, b: string | null): string {
  if (team === 'A') return (a && a.trim()) || 'Local'
  return (b && b.trim()) || 'Visitante'
}

export function parseFormation(formation: string): number[] {
  return formation.split('-').map(Number).filter(n => n > 0)
}

// Auto-build outfield rows for non-standard counts (best fit)
export function autoRows(outfield: number): number[] {
  if (outfield <= 0) return []
  if (outfield === 1) return [1]
  if (outfield === 2) return [1, 1]
  if (outfield === 3) return [2, 1]
  if (outfield === 4) return [2, 2]
  const def = Math.ceil(outfield / 3)
  const fwd = Math.floor(outfield / 3)
  const mid = outfield - def - fwd
  return mid > 0 ? [def, mid, fwd] : [def, outfield - def]
}

export function teamSizes(total: number): [number, number] {
  return [Math.ceil(total / 2), Math.floor(total / 2)]
}

// Genera todas las formaciones válidas de EXACTAMENTE 3 filas (DEF-MED-DEL)
// con cada fila >= 1, para una cantidad dada de jugadores de campo.
// Ej: outfield=5 -> ['1-1-3', '1-2-2', '1-3-1', '2-1-2', '2-2-1', '3-1-1'].
// Si hay menos de 3 jugadores de campo, no se puede armar (se devuelve []).
export function generateFormations(outfield: number): string[] {
  if (outfield < 3) return []
  const out: string[] = []
  for (let d = 1; d <= outfield - 2; d++) {
    for (let m = 1; m <= outfield - d - 1; m++) {
      const f = outfield - d - m
      out.push(`${d}-${m}-${f}`)
    }
  }
  return out.sort((a, b) => a.localeCompare(b))
}

export function defaultFormation(size: number): string {
  const outfield = Math.max(0, size - 1)
  const generated = generateFormations(outfield)
  return generated[0] ?? autoRows(outfield).join('-')
}

export function formationOptions(size: number): string[] {
  const outfield = Math.max(0, size - 1)
  const generated = generateFormations(outfield)
  if (generated.length > 0) return generated
  // Fallback para equipos chicos (1 ó 2 jugadores de campo) donde no se
  // pueden armar 3 filas: una sola opción auto.
  return [autoRows(outfield).join('-')]
}

export function rowsForTeam(formation: string | null, size: number): number[] {
  if (formation) return parseFormation(formation)
  return autoRows(Math.max(0, size - 1))
}

// Compute slot positions (GK at index 0) for a team. Team A occupies the top
// half (own goal at the top); Team B the bottom half (mirrored).
export function slotPositions(rows: number[], team: 'A' | 'B'): Slot[] {
  const slots: Slot[] = []
  slots.push({ index: 0, role: 'GK', x: 50, y: team === 'A' ? 7 : 93 })

  const nRows = rows.length
  let idx = 1
  rows.forEach((count, rowI) => {
    const role: SlotRole = rowI === 0 ? 'DEF' : rowI === nRows - 1 ? 'FWD' : 'MID'
    let y: number
    if (team === 'A') {
      y = nRows <= 1 ? 31 : 16 + (46 - 16) * (rowI / (nRows - 1))
    } else {
      y = nRows <= 1 ? 69 : 84 - (84 - 54) * (rowI / (nRows - 1))
    }
    for (let j = 0; j < count; j++) {
      const x = (100 * (j + 1)) / (count + 1)
      slots.push({ index: idx, role, x, y })
      idx++
    }
  })
  return slots
}

interface PlayerLite {
  id: string
  position: string
}

// Position-aware random assignment. GKs are placed in goal first; if a team has
// no real GK, a field player fills it. Outfield players are distributed across
// both teams matching their general position to the slot role where possible.
// Keyed by a generic id (use the match_participants row id so guests work too).
export function autoAssign(
  players: PlayerLite[],
  rowsA: number[],
  rowsB: number[],
): Record<string, { team: 'A' | 'B'; slot: number }> {
  const shuffle = <T,>(arr: T[]): T[] => {
    const a = [...arr]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }

  const result: Record<string, { team: 'A' | 'B'; slot: number }> = {}
  const gks = shuffle(players.filter(p => p.position === 'goalkeeper'))
  let field = shuffle(players.filter(p => p.position !== 'goalkeeper'))

  const aGk = gks.shift()
  const bGk = gks.shift()
  field = [...field, ...gks] // any extra keepers play outfield

  if (aGk) result[aGk.id] = { team: 'A', slot: 0 }
  else if (field.length) { const p = field.shift()!; result[p.id] = { team: 'A', slot: 0 } }
  if (bGk) result[bGk.id] = { team: 'B', slot: 0 }
  else if (field.length) { const p = field.shift()!; result[p.id] = { team: 'B', slot: 0 } }

  const outSlots = [
    ...slotPositions(rowsA, 'A').filter(s => s.index !== 0).map(s => ({ team: 'A' as const, slot: s.index, role: s.role })),
    ...slotPositions(rowsB, 'B').filter(s => s.index !== 0).map(s => ({ team: 'B' as const, slot: s.index, role: s.role })),
  ]
  // Fill by role tier (defenders first, then mids, then forwards) so positions
  // spread across both teams instead of piling onto one
  const tier = (r: SlotRole) => (r === 'DEF' ? 0 : r === 'MID' ? 1 : 2)
  outSlots.sort((a, b) => tier(a.role) - tier(b.role))

  const prefPos: Record<SlotRole, string> = {
    GK: 'goalkeeper', DEF: 'defender', MID: 'midfielder', FWD: 'forward',
  }
  for (const s of outSlots) {
    if (!field.length) break
    const want = prefPos[s.role]
    let i = field.findIndex(p => p.position === want)
    if (i === -1) i = 0
    const [p] = field.splice(i, 1)
    result[p.id] = { team: s.team, slot: s.slot }
  }
  return result
}
