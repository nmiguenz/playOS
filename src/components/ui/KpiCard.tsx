interface Props {
  value: string | number
  label: string
  accent?: string // clase de color para el valor (ej. 'text-emerald-400')
}

// Tarjeta KPI: valor grande + etiqueta. Estilo dashboard.
export function KpiCard({ value, label, accent = 'text-white' }: Props) {
  return (
    <div className="bg-gray-900 border border-white/5 rounded-xl p-3 text-center">
      <p className={`text-2xl font-bold ${accent}`}>{value}</p>
      <p className="text-gray-500 text-[11px] mt-1">{label}</p>
    </div>
  )
}
