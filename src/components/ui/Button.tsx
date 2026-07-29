import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerSolid'
type Size = 'sm' | 'md' | 'lg'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover font-semibold',
  secondary: 'bg-surface-2 text-fg hover:bg-surface border border-border',
  ghost: 'text-fg-muted hover:text-fg hover:bg-surface-2',
  // Abrir una acción destructiva
  danger: 'bg-live/10 text-live hover:bg-live/15 border border-live/25 font-medium',
  // Confirmarla: sólido, y con un rojo fijo que aguanta texto blanco en los dos temas
  dangerSolid: 'bg-live-solid text-white hover:brightness-110 font-semibold',
}

const SIZE: Record<Size, string> = {
  sm: 'text-xs px-3 py-1.5 rounded-lg gap-1.5',
  md: 'text-sm px-4 py-2.5 rounded-card gap-2',
  lg: 'text-base px-5 py-3.5 rounded-card gap-2',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  full?: boolean
  children: ReactNode
}

export function Button({
  variant = 'primary', size = 'md', full = false,
  className = '', children, ...rest
}: Props) {
  return (
    <button
      className={`inline-flex items-center justify-center transition-colors disabled:opacity-50 disabled:pointer-events-none ${VARIANT[variant]} ${SIZE[size]} ${full ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
