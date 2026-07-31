import type { ReactNode } from 'react'
import { Z } from '@/components/ui/z'

/**
 * La barra de acción fija de los formularios largos.
 *
 * Se apoya JUSTO ARRIBA de la navegación, no sobre ella. Las dos son `fixed`
 * pegadas abajo, y mientras esta no declaró z-index ni se corrió de lugar, la
 * nav (`Z.nav`) la tapaba y el botón de crear quedaba invisible: el formulario
 * se llenaba y no había con qué confirmarlo.
 *
 * El alto de la nav es el mismo `4rem + safe-area` que `AppLayout` ya reserva
 * abajo de la página.
 */
export function SubmitBar({ children }: { children: ReactNode }) {
  return (
    <div
      className="fixed left-0 right-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] bg-canvas/95 backdrop-blur-xl border-t border-border px-4 py-3"
      style={{ zIndex: Z.submitBar }}
    >
      {children}
    </div>
  )
}
