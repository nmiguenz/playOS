// Badge de rating estilo SofaScore. Escala PlayOS = 1–5.
// Color por tramo: verde fuerte (muy bueno) → verde → amarillo → naranja; gris si sin datos.
export function ratingColor(value: number | null): string {
  if (value == null) return 'bg-gray-600'
  if (value >= 4.3) return 'bg-emerald-500'
  if (value >= 3.8) return 'bg-green-600'
  if (value >= 3.0) return 'bg-yellow-600'
  return 'bg-orange-600'
}

export function RatingBadge({
  value,
  size = 'md',
}: {
  value: number | null
  size?: 'sm' | 'md' | 'lg'
}) {
  const cls =
    size === 'lg' ? 'text-base px-2 py-1 min-w-[3rem]'
    : size === 'sm' ? 'text-[11px] px-1 py-0.5 min-w-[2rem]'
    : 'text-xs px-1.5 py-0.5 min-w-[2.25rem]'
  return (
    <span className={`inline-flex items-center justify-center rounded font-bold text-white ${ratingColor(value)} ${cls}`}>
      {value != null ? value.toFixed(1) : '—'}
    </span>
  )
}
