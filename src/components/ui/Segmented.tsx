interface Option<T extends string | number> {
  value: T
  label: string
}

interface Props<T extends string | number> {
  options: Option<T>[]
  value: T | null
  onChange: (v: T) => void
  ariaLabel: string
}

/**
 * Chips en una fila con scroll horizontal. Se usa para el formato del partido,
 * donde las opciones no entran en el ancho de un celular.
 *
 * Es un `radiogroup` de verdad: se puede recorrer con el teclado y los lectores
 * de pantalla lo anuncian como una elección entre varias.
 */
export function Segmented<T extends string | number>({ options, value, onChange, ariaLabel }: Props<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      // -mx y px para que el primero y el último no queden pegados al borde al scrollear
      className="no-scrollbar flex gap-2 overflow-x-auto -mx-4 px-4"
    >
      {options.map(o => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`shrink-0 rounded-card border px-4 py-2 text-sm font-medium transition-colors ${
              active
                ? 'border-accent bg-accent/10 text-accent'
                : 'border-border bg-surface text-fg-muted hover:text-fg'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
