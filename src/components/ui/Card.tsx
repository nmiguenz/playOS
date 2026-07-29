import type { HTMLAttributes, ReactNode } from 'react'

interface Props extends HTMLAttributes<HTMLDivElement> {
  /** `surface` = card sobre el canvas. `subtle` = sub-panel dentro de una card. */
  tone?: 'surface' | 'subtle'
  /** Sin padding, para listas que manejan el suyo por fila. */
  flush?: boolean
  children: ReactNode
}

export function Card({ tone = 'surface', flush = false, className = '', children, ...rest }: Props) {
  const base = tone === 'surface'
    ? 'bg-surface border border-border'
    : 'bg-surface-2'
  return (
    <div className={`rounded-card ${base} ${flush ? '' : 'p-4'} ${className}`} {...rest}>
      {children}
    </div>
  )
}

/** Etiqueta de sección: chica, en mayúsculas, apagada. */
export function SectionLabel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-2xs uppercase tracking-wider font-semibold text-fg-muted ${className}`}>
      {children}
    </p>
  )
}

/** Un vacío es una invitación a hacer algo, no un cartel de "no hay nada". */
export function EmptyState({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-border px-4 py-8 text-center">
      <p className="text-sm text-fg-muted">{title}</p>
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-card bg-surface-2 ${className}`} />
}
