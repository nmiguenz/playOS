interface Props {
  value: string | number
  label: string
  accent?: string // clase de color para el valor (ej. 'text-accent')
}

// Tarjeta KPI: valor grande + etiqueta. Estilo dashboard.
export function KpiCard({ value, label, accent = 'text-fg' }: Props) {
  return (
    <div className="bg-surface border border-border rounded-xl p-3 text-center">
      <p className={`text-2xl font-bold ${accent}`}>{value}</p>
      <p className="text-fg-muted text-[11px] mt-1">{label}</p>
    </div>
  )
}
