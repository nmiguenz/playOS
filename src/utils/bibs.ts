/**
 * Las pecheras.
 *
 * En el fútbol amateur los equipos no tienen escudo: tienen color de pechera.
 * Nadie dice "el equipo A", dicen "los de naranja". Cada evento elige dos
 * colores al crearse y el partido los hereda; ese par identifica todo —
 * convocatoria, equipos, marcador, tabla, historial.
 *
 * Son los colores que hay en una bolsa de pecheras, no los de una rueda
 * cromática.
 *
 * REGLA: la pechera es una MARCA, nunca texto de color. El nombre del equipo va
 * al lado en `text-fg` normal. Así el amarillo no tiene que ser legible como
 * texto, solo visible como mancha, y no hay que resolver contraste dos veces.
 */

export type BibId =
  | 'naranja' | 'amarillo' | 'verde' | 'azul'
  | 'celeste' | 'rojo' | 'negro' | 'blanco'

export interface Bib {
  id: BibId
  /** Cómo se llama el equipo que la usa: "Naranjas". */
  team: string
  /** El color de la tela. */
  color: string
}

export const BIBS: Bib[] = [
  { id: 'naranja',  team: 'Naranjas',  color: '#F25C05' },
  { id: 'amarillo', team: 'Amarillos', color: '#E0A600' },
  { id: 'verde',    team: 'Verdes',    color: '#4C9A2A' },
  { id: 'azul',     team: 'Azules',    color: '#2563EB' },
  { id: 'celeste',  team: 'Celestes',  color: '#38A3D1' },
  { id: 'rojo',     team: 'Rojos',     color: '#C5221C' },
  { id: 'negro',    team: 'Negros',    color: '#262523' },
  { id: 'blanco',   team: 'Blancos',   color: '#F2F0EB' },
]

/** El par por defecto: lo que ve un evento viejo que nunca eligió pechera. */
export const DEFAULT_BIB_A: BibId = 'naranja'
export const DEFAULT_BIB_B: BibId = 'negro'

const BY_ID = new Map(BIBS.map(b => [b.id, b]))

/** La pechera de un id guardado, con su fallback. Nunca devuelve undefined. */
export function bibOf(id: string | null | undefined, side: 'A' | 'B'): Bib {
  const fallback = side === 'A' ? DEFAULT_BIB_A : DEFAULT_BIB_B
  return BY_ID.get((id ?? '') as BibId) ?? BY_ID.get(fallback)!
}

export interface BibPair { a: Bib; b: Bib }

/** Las dos pecheras de un partido, que las hereda del evento. */
export function bibPair(m: { bib_a?: string | null; bib_b?: string | null } | null | undefined): BibPair {
  return { a: bibOf(m?.bib_a, 'A'), b: bibOf(m?.bib_b, 'B') }
}
