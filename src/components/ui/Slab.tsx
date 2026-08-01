import type { ReactNode } from 'react'

/**
 * La placa: la superficie profunda donde va lo más importante de la pantalla.
 *
 * Es verde noche —la cancha de sintético bajo los reflectores— y es **fija en
 * los dos temas**, igual que `--pos-live-solid`. Se mira de lejos y de costado,
 * en un estacionamiento antes de entrar.
 *
 * OJO: acá adentro no sirve `text-fg`, que sigue al tema. Todo lo que se le
 * ponga encima va con `text-on-slab` o con las clases de abajo. Ese error ya lo
 * cometimos con los chips sobre la cancha y con la foto del ganador.
 */

interface Props {
  children: ReactNode
  className?: string
}

export function Slab({ children, className = '' }: Props) {
  return (
    <div className={`rounded-card bg-slab text-on-slab p-4 ${className}`}>
      {children}
    </div>
  )
}

/** Etiqueta chica sobre la placa: la versión de `SectionLabel` que no sigue al tema. */
export function SlabLabel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-2xs uppercase tracking-wider font-semibold text-on-slab/60 ${className}`}>
      {children}
    </p>
  )
}

/** La acción principal de la placa. El acento del tema no contrasta acá. */
export function SlabButton({ onClick, disabled, children }: {
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-lg bg-slab-accent text-slab font-bold text-sm py-2.5 disabled:opacity-50 hover:opacity-90 transition-opacity"
    >
      {children}
    </button>
  )
}
