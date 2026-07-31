interface Props {
  value: string | number
  label: string
  /** Clase de color para el valor (ej. 'text-accent'). */
  accent?: string
}

/** Un número grande con su etiqueta. El número va en mono, como un marcador. */
export function KpiCard({ value, label, accent = 'text-fg' }: Props) {
  return (
    <div className="rounded-card border border-border bg-surface py-3 px-2 text-center">
      <p className={`tabular text-lg font-semibold leading-none ${accent}`}>{value}</p>
      <p className="text-2xs text-fg-muted mt-1">{label}</p>
    </div>
  )
}
