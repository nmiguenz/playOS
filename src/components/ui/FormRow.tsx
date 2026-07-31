import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

interface Props {
  icon?: ReactNode
  label: string
  /** Lo que se muestra debajo de la etiqueta. Si no hay, se usa `placeholder`. */
  value?: ReactNode
  placeholder?: string
  /** Con `onClick` la fila se comporta como botón y muestra el chevron. */
  onClick?: () => void
  /** Línea de ayuda debajo del valor. */
  hint?: string
  children?: ReactNode
}

/**
 * La fila del formulario: icono a la izquierda, etiqueta chica arriba, el valor
 * abajo, y chevron si lleva a algún lado.
 *
 * Cuando el valor está vacío, el placeholder ocupa su lugar en gris, así la fila
 * siempre tiene la misma altura y el formulario no salta al completarse.
 */
export function FormRow({ icon, label, value, placeholder, onClick, hint, children }: Props) {
  const body = (
    <>
      {icon && <span className="text-fg-muted shrink-0 mt-0.5">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-2xs uppercase tracking-wider font-semibold text-fg-muted">
          {label}
        </span>
        {(value || placeholder) && (
          <span className={`block text-sm mt-0.5 truncate ${value ? 'text-fg' : 'text-fg-muted'}`}>
            {value || placeholder}
          </span>
        )}
        {children}
        {hint && <span className="block text-2xs text-fg-muted mt-1 leading-snug">{hint}</span>}
      </span>
      {onClick && <ChevronRight size={17} className="text-fg-muted shrink-0 mt-0.5" />}
    </>
  )

  const className = 'w-full flex items-start gap-3 px-4 py-3.5 text-left'

  return onClick
    ? <button type="button" onClick={onClick} className={`${className} hover:bg-surface-2 transition-colors`}>{body}</button>
    : <div className={className}>{body}</div>
}

/** Bloque de filas: hairline entre ellas, borde y fondo alrededor. */
export function FormGroup({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-card border border-border bg-surface overflow-hidden divide-y divide-border">
      {children}
    </div>
  )
}
