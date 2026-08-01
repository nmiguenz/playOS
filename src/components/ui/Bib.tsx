import type { Bib as BibData } from '@/utils/bibs'

/** Los tamaños en los que aparece el escudo. */
const SIZE = {
  xs: { w: 11, h: 13 },
  sm: { w: 15, h: 17 },
  md: { w: 26, h: 30 },
  lg: { w: 36, h: 42 },
} as const

interface Props {
  bib: BibData
  size?: keyof typeof SIZE
  /**
   * Sobre la placa. Lo mete en un círculo claro, que es lo que hace SofaScore
   * con los escudos de los clubes sobre fondo oscuro — y de paso resuelve la
   * pechera negra, que sin el círculo desaparecería.
   */
  onSlab?: boolean
  className?: string
}

/**
 * El escudo de una pechera.
 *
 * Va en SVG y no como imagen: se recolorea con el color del evento, escala sin
 * pixelarse, sirve en los dos temas y no suma peso al service worker. Un PNG
 * por combinación de color sería inmanejable.
 *
 * El anillo del borde no es decoración: sin él, la pechera blanca desaparece
 * sobre el canvas claro.
 */
export function Bib({ bib, size = 'md', onSlab = false, className = '' }: Props) {
  const { w, h } = SIZE[size]
  const shield = (
    <svg
      width={w}
      height={h}
      viewBox="0 0 24 28"
      role="img"
      aria-label={bib.team}
      className={onSlab ? '' : className}
    >
      <path
        d="M12 1 22 4.6V14c0 6-4.4 10.5-10 13C6.4 24.5 2 20 2 14V4.6z"
        fill={bib.color}
        stroke="rgba(0,0,0,.22)"
        strokeWidth={1.1}
        paintOrder="stroke"
      />
      {/* La silueta de la pechera. A tamaño chico se lee como textura, y está bien. */}
      <path d="M7.7 9.2h3.1L12 10.9l1.2-1.7h3.1v8.6H7.7z" fill="rgba(255,255,255,.32)" />
    </svg>
  )

  if (!onSlab) return shield

  return (
    <span
      className={`rounded-full grid place-items-center shrink-0 ${className}`}
      style={{ background: 'var(--pos-on-slab)', padding: size === 'lg' ? '0.5rem' : '0.4rem' }}
    >
      {shield}
    </span>
  )
}
