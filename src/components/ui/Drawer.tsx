import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { Z } from '@/components/ui/z'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  /** El icono de lo que abriste, arriba a la derecha. */
  icon?: ReactNode
  children: ReactNode
}

/**
 * Cajón lateral: entra desde la derecha, ocupa todo el alto y parte del ancho.
 *
 * Es lo contrario de `Sheet`, que sube desde abajo y se lee como un cartel de
 * alerta. Acá el contenido es una pantalla en la que uno se queda: el pedazo de
 * app que sigue viéndose al costado es lo que avisa que no te fuiste a otro
 * lado.
 *
 * VA EN UN PORTAL, y no es opcional: la barra de la app tiene `backdrop-blur`, y
 * un `backdrop-filter` convierte al elemento en bloque contenedor de sus
 * descendientes `fixed`. Montado adentro del header, el `inset-0` se medía
 * contra el header y el cajón salía del alto de la barra.
 *
 * Queda montado siempre y se corre fuera de pantalla cuando está cerrado. Es lo
 * que hace que la transición ande en los dos sentidos sin llevar la cuenta de
 * la animación con estado. `inert` se encarga de que, cerrado, no exista para
 * el teclado ni para un lector de pantalla.
 */
export function Drawer({ open, onClose, title, icon, children }: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    // Se bloquea el scroll de atrás mientras el cajón está abierto.
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  return createPortal(
    <div
      className={`fixed inset-0 ${open ? '' : 'pointer-events-none'}`}
      style={{ zIndex: Z.sheet }}
      inert={!open}
    >
      <div
        onClick={onClose}
        role="presentation"
        className={`absolute inset-0 bg-black/50 transition-opacity duration-200 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`absolute inset-y-0 right-0 w-[86%] max-w-sm bg-canvas border-l border-border flex flex-col transition-transform duration-200 ease-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <header className="flex items-center gap-2 px-3 py-3 border-b border-border shrink-0 pt-[calc(0.75rem+env(safe-area-inset-top))]">
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="-ml-1 p-1.5 text-fg-muted hover:text-fg transition-colors shrink-0"
          >
            <X size={19} />
          </button>
          <h2 className="text-base font-semibold text-fg truncate flex-1">{title}</h2>
          {/* El icono de lo que abriste, en el ángulo superior derecho. */}
          {icon && <span className="text-fg-muted shrink-0 pr-1.5">{icon}</span>}
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </aside>
    </div>,
    document.body,
  )
}
