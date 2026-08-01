import type { ReactNode } from 'react'

interface Props {
  title: string
  /** Un contador ("7 / 10", "2"). Va en mono, apagado. */
  count?: ReactNode
  /** Una acción a la derecha ("Ver todos"). Excluyente con `count`. */
  action?: { label: string; onClick: () => void }
  className?: string
}

/**
 * Encabezado de sección con la acción a la derecha.
 *
 * Es el patrón "Live Matches · See All" de la referencia: el título dice qué es
 * y la acción de la derecha dice a dónde sigue, sin gastar una fila entera en
 * un botón. Reemplaza a los `SectionLabel` sueltos en las pantallas de lista.
 */
export function SectionHeader({ title, count, action, className = '' }: Props) {
  return (
    <div className={`flex items-baseline gap-2 ${className}`}>
      <h2 className="text-sm font-bold text-fg tracking-tight">{title}</h2>
      {count != null && (
        <span className="tabular ml-auto text-2xs text-fg-muted">{count}</span>
      )}
      {action && (
        <button
          onClick={action.onClick}
          className="ml-auto text-xs font-semibold text-accent hover:text-accent-hover transition-colors"
        >
          {action.label}
        </button>
      )}
    </div>
  )
}
