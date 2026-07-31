import { useEffect, useRef, useState } from 'react'

// Histéresis: se condensa pasando los 48px y recién se expande al bajar de 24.
// Con un solo umbral, quedarse justo en el borde hace titilar la barra.
const CONDENSE_AT = 48
const EXPAND_AT = 24

/**
 * `true` cuando la página está scrolleada lo suficiente como para condensar la
 * barra (y el título grande de los formularios).
 *
 * El scroll se lee dentro de un `requestAnimationFrame` y solo se hace `setState`
 * cuando el estado *cambia*: si no, la barra re-renderizaría en cada píxel.
 */
export function useCondensedHeader(): boolean {
  const [condensed, setCondensed] = useState(false)
  const ticking = useRef(false)
  // Se guarda aparte del estado para poder compararlo sin re-suscribir el listener.
  const current = useRef(false)

  useEffect(() => {
    function evaluate() {
      ticking.current = false
      const y = window.scrollY
      const next = current.current ? y > EXPAND_AT : y > CONDENSE_AT
      if (next !== current.current) {
        current.current = next
        setCondensed(next)
      }
    }

    function onScroll() {
      if (ticking.current) return
      ticking.current = true
      requestAnimationFrame(evaluate)
    }

    // Al montar puede haber scroll restaurado por el navegador.
    evaluate()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return condensed
}
