import { bibOf } from '@/utils/bibs'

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

/** Lo mínimo que hace falta para saber cómo se llama un equipo. */
export interface TeamNaming {
  team_a_name: string | null
  team_b_name: string | null
  bib_a?: string | null
  bib_b?: string | null
}

/**
 * Cómo se llama un equipo. Es el ÚNICO lugar que lo decide.
 *
 * Manda el nombre que puso el organizador. Si no puso ninguno, cae en el color
 * de la pechera —"Naranjas", "Negros"— y no en "Local"/"Visitante", que es
 * lenguaje de televisión: en una cancha de sintético nadie dice "el equipo A".
 */
export function teamName(team: 'A' | 'B', m: TeamNaming): string {
  const custom = team === 'A' ? m.team_a_name : m.team_b_name
  if (custom && custom.trim()) return custom.trim()
  return bibOf(team === 'A' ? m.bib_a : m.bib_b, team).team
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

// Una formación "encaja" si su total (arquero + jugadores de campo) = tamaño del
// equipo. Si la guardada quedó chica (se sumaron jugadores después de crear el
// partido), se usa la formación por defecto del tamaño actual para que haya
// slots para todos.
export function fitFormation(formation: string | null, size: number): string {
  if (formation) {
    const rows = parseFormation(formation)
    if (rows.length > 0 && rows.reduce((a, b) => a + b, 0) + 1 === size) return formation
  }
  return defaultFormation(size)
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

  // Buckets por posición (mezclados internamente para aleatoriedad)
  const buckets: Record<'GK' | 'DEF' | 'MID' | 'FWD', PlayerLite[]> = {
    GK: shuffle(players.filter(p => p.position === 'goalkeeper')),
    DEF: shuffle(players.filter(p => p.position === 'defender')),
    MID: shuffle(players.filter(p => p.position === 'midfielder')),
    FWD: shuffle(players.filter(p => p.position === 'forward')),
  }

  // Slots por equipo agrupados por rol
  type RoleSlot = { team: 'A' | 'B'; slot: number }
  function slotsByTeam(rows: number[], team: 'A' | 'B') {
    const ss = slotPositions(rows, team)
    const gk: RoleSlot[] = ss.filter(s => s.role === 'GK').map(s => ({ team, slot: s.index }))
    const byRole: Record<'DEF' | 'MID' | 'FWD', RoleSlot[]> = { DEF: [], MID: [], FWD: [] }
    for (const s of ss) {
      if (s.role === 'GK') continue
      byRole[s.role as 'DEF' | 'MID' | 'FWD'].push({ team, slot: s.index })
    }
    return { gk, byRole }
  }
  const a = slotsByTeam(rowsA, 'A')
  const b = slotsByTeam(rowsB, 'B')

  // 1) Arqueros: uno a cada arco si hay
  for (const team of [a, b]) {
    if (team.gk.length > 0 && buckets.GK.length > 0) {
      const slot = team.gk.shift()!
      const p = buckets.GK.shift()!
      result[p.id] = { team: slot.team, slot: slot.slot }
    }
  }
  // GKs sobrantes se vuelven defensores (suelen aguantar atrás)
  if (buckets.GK.length > 0) {
    buckets.DEF.push(...buckets.GK)
    buckets.GK.length = 0
  }

  // 2) Cada rol del campo: alternar A/B hasta llenar o agotar pool
  const roles: ('DEF' | 'MID' | 'FWD')[] = ['DEF', 'MID', 'FWD']
  for (const role of roles) {
    const slotsA = a.byRole[role]
    const slotsB = b.byRole[role]
    let turn: 'A' | 'B' = 'A'
    while ((slotsA.length > 0 || slotsB.length > 0) && buckets[role].length > 0) {
      const useA = turn === 'A' ? slotsA.length > 0 : slotsB.length === 0
      const slot = useA ? slotsA.shift()! : slotsB.shift()!
      const p = buckets[role].shift()!
      result[p.id] = { team: slot.team, slot: slot.slot }
      turn = turn === 'A' ? 'B' : 'A'
    }
  }

  // 3) Fallback: si quedan slots sin cubrir en un rol, agarrar de pools vecinos
  const fallback: Record<'DEF' | 'MID' | 'FWD', ('DEF' | 'MID' | 'FWD' | 'GK')[]> = {
    DEF: ['MID', 'FWD', 'GK'],
    MID: ['DEF', 'FWD', 'GK'],
    FWD: ['MID', 'DEF', 'GK'],
  }
  function fillFromFallback(slots: RoleSlot[], role: 'DEF' | 'MID' | 'FWD') {
    for (const fb of fallback[role]) {
      while (slots.length > 0 && buckets[fb].length > 0) {
        const slot = slots.shift()!
        const p = buckets[fb].shift()!
        result[p.id] = { team: slot.team, slot: slot.slot }
      }
    }
  }
  for (const role of roles) {
    fillFromFallback(a.byRole[role], role)
    fillFromFallback(b.byRole[role], role)
  }

  // 4) Si quedan slots GK sin asignar (no había arqueros) → cualquier sobrante
  function fillGkFromAny(slots: RoleSlot[]) {
    for (const pool of ['DEF', 'MID', 'FWD', 'GK'] as const) {
      while (slots.length > 0 && buckets[pool].length > 0) {
        const slot = slots.shift()!
        const p = buckets[pool].shift()!
        result[p.id] = { team: slot.team, slot: slot.slot }
      }
    }
  }
  fillGkFromAny(a.gk)
  fillGkFromAny(b.gk)

  return result
}
