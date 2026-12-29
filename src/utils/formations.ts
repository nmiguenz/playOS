import { bibOf } from '@/utils/bibs'

export type SlotRole = 'GK' | 'DEF' | 'MID' | 'FWD'

export interface Slot {
  index: number
  role: SlotRole
  x: number // 0-100, horizontal
  y: number // 0-100, vertical across the full pitch
}

// Las formaciones no se curan: se generan todas las combinaciones válidas según
// la cantidad de jugadores de campo de cada equipo. Ver generateFormations() y
// formationOptions().
//
// Cuántas líneas tiene una formación lo decide el tamaño del equipo, no el
// gusto: en una cancha de cinco no hay tres líneas. Ver linesFor().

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
  return customTeamName(team, m) ?? bibOf(team === 'A' ? m.bib_a : m.bib_b, team).team
}

/**
 * El nombre que alguien escribió, o null. "Local" y "Visitante" no cuentan: el
 * tablero los guardaba solo al confirmar los equipos, y por eso el mismo partido
 * se llamaba "Naranjas" antes de jugarse y "Local" después. Hay partidos viejos
 * con esos valores en la base; ignorarlos acá los arregla sin tocar datos.
 */
export function customTeamName(team: 'A' | 'B', m: TeamNaming): string | null {
  const name = (team === 'A' ? m.team_a_name : m.team_b_name)?.trim()
  return !name || name === (team === 'A' ? 'Local' : 'Visitante') ? null : name
}

export function parseFormation(formation: string): number[] {
  return formation.split('-').map(Number).filter(n => n > 0)
}

/**
 * Cuántas líneas de juego tiene un equipo de `size` jugadores (arquero incluido).
 *
 * Menos de 6 por equipo: DOS líneas. Un fútbol 5 se para 2-2, 3-1 o 1-3; nadie
 * juega un 1-1-2. Recién con 6 o más aparece el mediocampo como línea propia.
 */
export function linesFor(size: number): number {
  const outfield = Math.max(0, size - 1)
  if (outfield <= 1) return outfield
  return size < 6 ? 2 : 3
}

// Auto-build outfield rows for non-standard counts (best fit). Respeta linesFor():
// hasta 4 jugadores de campo devuelve dos filas, de 5 en adelante tres.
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

/** Todas las formas de repartir `total` en exactamente `parts` filas de 1 o más. */
function compositions(total: number, parts: number): number[][] {
  if (parts <= 0 || total < parts) return []
  if (parts === 1) return [[total]]
  const out: number[][] = []
  for (let first = 1; first <= total - (parts - 1); first++) {
    for (const rest of compositions(total - first, parts - 1)) out.push([first, ...rest])
  }
  return out
}

// Genera todas las formaciones válidas para una cantidad dada de jugadores de
// campo, con la cantidad de líneas que admite el tamaño del equipo.
// Ej: outfield=4 (fútbol 5) -> ['1-3', '2-2', '3-1'].
//     outfield=5 (fútbol 6) -> ['1-1-3', '1-2-2', ... '3-1-1'].
export function generateFormations(
  outfield: number,
  lines: number = linesFor(outfield + 1),
): string[] {
  return compositions(outfield, lines)
    .map(rows => rows.join('-'))
    .sort((a, b) => a.localeCompare(b))
}

// El reparto sensato para un tamaño, cuando no se sabe quién juega. Sale de
// autoRows y no de la primera generada, que por orden alfabético era "1-1-3":
// un defensor y tres delanteros.
export function defaultFormation(size: number): string {
  return autoRows(Math.max(0, size - 1)).join('-')
}

export function formationOptions(size: number): string[] {
  const outfield = Math.max(0, size - 1)
  const generated = generateFormations(outfield, linesFor(size))
  if (generated.length > 0) return generated
  // Fallback para equipos de un solo jugador de campo: una sola opción auto.
  return [autoRows(outfield).join('-')]
}

export function rowsForTeam(formation: string | null, size: number): number[] {
  if (formation) return parseFormation(formation)
  return autoRows(Math.max(0, size - 1))
}

/**
 * La formación que se va a usar de verdad.
 *
 * Una guardada "encaja" si suma el tamaño actual del equipo Y tiene la cantidad
 * de líneas que corresponde a ese tamaño. Lo segundo es lo que reacomoda solos a
 * los partidos viejos: un fútbol 5 guardado como "1-1-2" deja de encajar y pasa
 * a pararse en dos líneas sin tocar la base.
 *
 * Cuando no encaja, manda el plantel: la formación sale de las posiciones que
 * declararon los que van a jugar. Sin plantel a mano, el reparto por defecto.
 */
export function fitFormation(formation: string | null, size: number, squad?: string[]): string {
  if (formation) {
    const rows = parseFormation(formation)
    if (rows.length === linesFor(size) && rows.reduce((a, b) => a + b, 0) + 1 === size) {
      return formation
    }
  }
  return squad && squad.length > 0 ? squadFormation(squad, size) : defaultFormation(size)
}

// ---------------------------------------------------------------------------
// La formación sale del plantel
// ---------------------------------------------------------------------------

/** En qué línea juega alguien según lo que declaró. El arquero de más, atrás. */
function outfieldRole(position: string): 'DEF' | 'MID' | 'FWD' {
  if (position === 'defender' || position === 'goalkeeper') return 'DEF'
  if (position === 'forward') return 'FWD'
  return 'MID'
}

/**
 * Ajusta las filas deseadas a los jugadores que hay, con mínimo 1 por fila.
 *
 * `want` puede venir en cualquier escala (se cuenta sobre todos los confirmados
 * y se aplica a un equipo): lo que importa es la proporción. El sobrante se
 * reparte por resto mayor, así una fracción de .5 exacta queda atrás.
 */
function scaleRows(want: number[], total: number): number[] {
  const n = want.length
  if (n === 0 || total <= 0) return []
  const sum = want.reduce((a, b) => a + b, 0)
  // Nadie declaró nada: reparto parejo.
  const base = sum > 0 ? want.map(w => (w * total) / sum) : want.map(() => total / n)

  const rows = base.map(v => Math.max(1, Math.floor(v)))
  const byRemainder = base
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac)

  let diff = total - rows.reduce((a, b) => a + b, 0)
  for (let k = 0; diff > 0; k++, diff--) rows[byRemainder[k % n].i]++
  while (diff < 0) {
    let big = 0
    for (let i = 1; i < n; i++) if (rows[i] > rows[big]) big = i
    if (rows[big] <= 1) break
    rows[big]--
    diff++
  }
  return rows
}

/**
 * La formación de un equipo de `size` según dónde dijeron que juegan.
 *
 * `positions` son los `general_position` de TODOS los confirmados del partido,
 * no los de un equipo: quién queda en cada equipo se decide después, y las dos
 * pantallas que dibujan la cancha (el tablero y la previa del detalle) tienen
 * que llegar a la misma formación para que los `slot_index` coincidan.
 *
 * Con dos líneas los mediocampistas se parten al medio entre el fondo y el
 * ataque, que es lo que pasa en una cancha de cinco.
 */
export function squadFormation(positions: string[], size: number): string {
  const outfield = Math.max(0, size - 1)
  const lines = linesFor(size)
  if (lines <= 0) return ''
  if (lines === 1) return String(outfield)

  // Un arquero POR EQUIPO se queda en el arco; los de más juegan de campo.
  // Cuántos equipos cubre el pozo sale de su propio tamaño: la campana lo llama
  // con los confirmados de los dos, y la cancha en vivo con los de uno solo.
  const teams = Math.max(1, Math.round(positions.length / size))
  const rest = [...positions]
  for (let i = 0; i < teams; i++) {
    const keeper = rest.indexOf('goalkeeper')
    if (keeper < 0) break
    rest.splice(keeper, 1)
  }

  let def = 0, mid = 0, fwd = 0
  for (const p of rest) {
    const role = outfieldRole(p)
    if (role === 'DEF') def++
    else if (role === 'MID') mid++
    else fwd++
  }

  const want = lines === 3 ? [def, mid, fwd] : [def + mid / 2, fwd + mid / 2]
  return scaleRows(want, outfield).join('-')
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

// ---------------------------------------------------------------------------
// Dónde se para cada uno
// ---------------------------------------------------------------------------

export interface SquadMember {
  /** El id del participante (sirve también para invitados sin cuenta). */
  id: string
  /** Lo que declaró: users.general_position. */
  position: string
  /**
   * Goles + puntuación. Solo desempata: a igual posición declarada, el que más
   * hizo va más adelante. Sin dato, cero para todos.
   */
  attack?: number
}

const DEPTH_RANK: Record<'DEF' | 'MID' | 'FWD', number> = { DEF: 0, MID: 1, FWD: 2 }

function depthOf(p: SquadMember): number {
  return DEPTH_RANK[outfieldRole(p.position)]
}

/**
 * Los jugadores de un equipo ordenados del más de atrás al más de adelante.
 *
 * Manda la posición declarada. A igualdad sube el de más goles y puntuación, y
 * de ahí sale sola la regla que se pedía: si en un fútbol 5 parado 2-2 hay tres
 * defensores, los dos de menos goles y puntos se quedan atrás y el tercero pasa
 * a la línea de arriba. No hace falta ninguna rama especial para ese caso.
 */
export function orderByDepth<T extends SquadMember>(players: T[]): T[] {
  return [...players].sort((a, b) => {
    const d = depthOf(a) - depthOf(b)
    if (d !== 0) return d
    return (a.attack ?? 0) - (b.attack ?? 0)
  })
}

/**
 * Ubica a un equipo en su formación: el arco primero, el resto de atrás para
 * adelante. Los que no entran en la cancha quedan con un slot fuera de rango,
 * que es como el tablero muestra "sin ubicar".
 */
export function placeByDepth(
  team: SquadMember[],
  rows: number[],
  side: 'A' | 'B',
  out: Record<string, { team: 'A' | 'B'; slot: number }>,
): void {
  const slots = slotPositions(rows, side)
  const rest = [...team]

  // El arco: un arquero declarado si hay; si no, el de perfil menos ofensivo.
  const goal = slots.find(s => s.role === 'GK')
  if (goal && rest.length > 0) {
    let pick = rest.findIndex(p => p.position === 'goalkeeper')
    if (pick < 0) {
      pick = 0
      for (let i = 1; i < rest.length; i++) {
        const better = depthOf(rest[i]) - depthOf(rest[pick])
        if (better < 0 || (better === 0 && (rest[i].attack ?? 0) < (rest[pick].attack ?? 0))) pick = i
      }
    }
    const [keeper] = rest.splice(pick, 1)
    out[keeper.id] = { team: side, slot: goal.index }
  }

  const field = slots.filter(s => s.role !== 'GK')
  orderByDepth(rest).forEach((p, i) => {
    out[p.id] = { team: side, slot: field[i]?.index ?? slots.length + (i - field.length) }
  })
}

/**
 * Reparto aleatorio respetando posiciones, para cuando no hay historial del
 * evento como para equilibrar (ver teamBalance.ts).
 *
 * El azar decide QUIÉN va a cada equipo; DÓNDE se para cada uno ya no es al
 * azar: lo resuelve placeByDepth con la posición declarada.
 */
export function autoAssign(
  players: SquadMember[],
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

  const sizeA = rowsA.reduce((a, b) => a + b, 0) + 1
  const sizeB = rowsB.reduce((a, b) => a + b, 0) + 1
  const teamA: SquadMember[] = []
  const teamB: SquadMember[] = []

  // 1) Arqueros: uno a cada arco antes que nada.
  const keepers = shuffle(players.filter(p => p.position === 'goalkeeper'))
  const outfield = shuffle(players.filter(p => p.position !== 'goalkeeper'))
  if (keepers.length > 0) teamA.push(keepers.shift()!)
  if (keepers.length > 0) teamB.push(keepers.shift()!)

  // 2) El resto, alternando por rol para no amontonar los defensores de un lado.
  //    Los arqueros que sobraron vuelven al pozo: juegan de campo.
  const byRole: Record<'DEF' | 'MID' | 'FWD', SquadMember[]> = { DEF: [], MID: [], FWD: [] }
  for (const p of [...keepers, ...outfield]) byRole[outfieldRole(p.position)].push(p)

  let turnA = teamA.length <= teamB.length
  for (const role of ['DEF', 'MID', 'FWD'] as const) {
    for (const p of byRole[role]) {
      const toA = teamA.length >= sizeA ? false : teamB.length >= sizeB ? true : turnA
      if (toA) teamA.push(p)
      else teamB.push(p)
      turnA = !turnA
    }
  }

  // 3) Cada equipo se para según lo que declaró su gente.
  const result: Record<string, { team: 'A' | 'B'; slot: number }> = {}
  placeByDepth(teamA, rowsA, 'A', result)
  placeByDepth(teamB, rowsB, 'B', result)
  return result
}
