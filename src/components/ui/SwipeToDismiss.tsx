import { useRef, useState, type ReactNode } from 'react'
import { Trash2, X } from 'lucide-react'

interface Props {
  /** Se llama con la fila ya fuera de vista. Quien la muestra la saca de su lista. */
  onDismiss: () => void
  /** Qué se está por sacar, para el lector de pantalla. */
  label: string
  children: ReactNode
}

/** Cuánto hay que arrastrar para que se borre: lo que sea más corto de los dos. */
const THRESHOLD_PX = 96
const THRESHOLD_RATIO = 0.4

/** Antes de esto no se decide el eje: puede ser el arranque de un scroll. */
const AXIS_LOCK_PX = 8

/** Lo que tarda en irse. Igual que la transición del cajón. */
const EXIT_MS = 200

/**
 * Deslizar hacia la izquierda para eliminar.
 *
 * Escrito con Pointer Events y un `transform`, sin librería de gestos: el
 * proyecto no tiene ninguna —el único arrastre es el de la cancha, que usa
 * @dnd-kit— y traer una entera para un swipe de una sola pantalla no se paga.
 *
 * Tres cosas que parecen detalle y no lo son:
 *
 * - El eje se decide recién a los primeros píxeles, y ahí se captura el puntero.
 *   Capturándolo en el `down`, el cajón dejaría de scrollear con el dedo.
 * - Un arrastre no es un click. Sin cortarlo, soltar la fila abriría el partido.
 * - El botón "×" no es un adorno: el deslizado no existe para el teclado ni para
 *   un lector de pantalla, y con mouse no es un gesto natural. Sin él, eliminar
 *   sería una función solo para dedos.
 */
export function SwipeToDismiss({ onDismiss, label, children }: Props) {
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const start = useRef<{ x: number; y: number } | null>(null)
  // null = todavía no se sabe si el gesto es horizontal o vertical.
  const axis = useRef<'x' | 'y' | null>(null)
  // Hubo arrastre: el click que viene después no cuenta.
  const moved = useRef(false)
  // El mismo desplazamiento, en ref: al soltar hay que decidir con el último
  // valor, no con el que alcanzó a renderizar el `move` anterior.
  const offset = useRef(0)
  const wrap = useRef<HTMLDivElement>(null)

  function threshold(): number {
    return Math.min(THRESHOLD_PX, (wrap.current?.offsetWidth ?? 320) * THRESHOLD_RATIO)
  }

  function slide(next: number) {
    offset.current = next
    setDx(next)
  }

  function leave() {
    setLeaving(true)
    setDragging(false)
    slide(-(wrap.current?.offsetWidth ?? 400))
    window.setTimeout(onDismiss, EXIT_MS)
  }

  function reset() {
    start.current = null
    axis.current = null
    setDragging(false)
    slide(0)
  }

  function onPointerDown(e: React.PointerEvent) {
    if (leaving || e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY }
    axis.current = null
    moved.current = false
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!start.current || leaving) return
    const moveX = e.clientX - start.current.x
    const moveY = e.clientY - start.current.y

    if (axis.current === null) {
      if (Math.abs(moveX) < AXIS_LOCK_PX && Math.abs(moveY) < AXIS_LOCK_PX) return
      // Vertical: es el scroll del cajón, no un borrado. Se suelta el gesto.
      if (Math.abs(moveY) >= Math.abs(moveX)) { start.current = null; axis.current = 'y'; return }
      axis.current = 'x'
      moved.current = true
      setDragging(true)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    // Solo hacia la izquierda: a la derecha no hay nada que hacer.
    slide(Math.min(0, moveX))
  }

  function onPointerUp() {
    if (axis.current !== 'x') { reset(); return }
    if (offset.current <= -threshold()) leave()
    else reset()
  }

  const progress = Math.min(1, Math.abs(dx) / threshold())

  return (
    <div ref={wrap} className="relative overflow-hidden rounded-card group">
      {/* El fondo que se descubre al arrastrar. */}
      <div
        aria-hidden
        className="absolute inset-0 flex items-center justify-end pr-4 bg-live-solid rounded-card"
        style={{ opacity: progress }}
      >
        <Trash2 size={18} className="text-white" />
      </div>

      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={reset}
        onClickCapture={e => {
          if (!moved.current) return
          e.preventDefault()
          e.stopPropagation()
          moved.current = false
        }}
        className={`relative ${
          dragging ? '' : 'motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out'
        }`}
        style={{ transform: `translateX(${dx}px)`, touchAction: 'pan-y' }}
      >
        {children}
      </div>

      {/* Para teclado y mouse, que no tienen deslizado. */}
      <button
        onClick={leave}
        aria-label={`Eliminar: ${label}`}
        // Tapa al chevron a propósito: en el hover, el gesto disponible es este.
        className="absolute top-1/2 right-1.5 -translate-y-1/2 p-1 rounded-full bg-surface-2 border border-border text-fg-muted opacity-0 focus-visible:opacity-100 group-hover:opacity-100 hover:text-fg transition-opacity"
      >
        <X size={13} />
      </button>
    </div>
  )
}
