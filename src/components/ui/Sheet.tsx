import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

// Una sola escala de z-index para toda la app, en vez de los z-[60]/z-[70]
// sueltos que ya habían divergido.
export const Z = {
  nav: 50,
  header: 40,
  sheet: 70,
  lightbox: 80,
} as const

interface Props {
  open: boolean
  onClose: () => void
  title?: string
  /** Oculta la X (para hojas que se cierran con una acción explícita). */
  hideClose?: boolean
  children: ReactNode
}

/**
 * Hoja inferior en mobile, diálogo centrado en pantallas grandes.
 * Se cierra tocando afuera o con Escape.
 */
export function Sheet({ open, onClose, title, hideClose = false, children }: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    // Se bloquea el scroll de atrás mientras la hoja está abierta.
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center sm:p-4"
      style={{ zIndex: Z.sheet }}
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-md bg-canvas border-t sm:border border-border rounded-t-2xl sm:rounded-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4 max-h-[85dvh] overflow-y-auto"
      >
        <div className="sm:hidden mx-auto h-1 w-9 rounded-full bg-border" />
        {(title || !hideClose) && (
          <div className="flex items-center justify-between gap-3">
            {title && <h2 className="text-base font-semibold text-fg">{title}</h2>}
            {!hideClose && (
              <button
                onClick={onClose}
                aria-label="Cerrar"
                className="ml-auto text-fg-muted hover:text-fg transition-colors"
              >
                <X size={18} />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}
