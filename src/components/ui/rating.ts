// Escala de valoración de PlayOS: 1 a 5.
//
// `ratingTone` devuelve el nombre del tramo, y de ahí salen tanto la clase de
// Tailwind como la variable CSS para los SVG. Antes esto se resolvía haciendo
// `ratingColor(v).replace('bg-','')` y buscando el resultado en un mapa de hex:
// bastaba cambiar una clase para que el color se cayera a gris sin avisar.

export type RatingTone = 'high' | 'good' | 'mid' | 'low' | 'none'

export function ratingTone(value: number | null): RatingTone {
  if (value == null) return 'none'
  if (value >= 4.3) return 'high'
  if (value >= 3.8) return 'good'
  if (value >= 3.0) return 'mid'
  return 'low'
}

const BG: Record<RatingTone, string> = {
  high: 'bg-rating-high',
  good: 'bg-rating-good',
  mid: 'bg-rating-mid',
  low: 'bg-rating-low',
  none: 'bg-rating-none',
}

export function ratingColor(value: number | null): string {
  return BG[ratingTone(value)]
}

/** Para `stroke`/`fill` de SVG, que no entienden clases de Tailwind. */
export function ratingVar(value: number | null): string {
  return `var(--pos-rating-${ratingTone(value)})`
}
