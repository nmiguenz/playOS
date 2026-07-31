import { ratingColor } from '@/components/ui/rating'

/** La nota de un jugador, con el color del tramo al que pertenece. */
export function RatingBadge({
  value,
  size = 'md',
}: {
  value: number | null
  size?: 'sm' | 'md' | 'lg'
}) {
  const cls =
    size === 'lg' ? 'text-base px-2 py-1 min-w-[3rem]'
    : size === 'sm' ? 'text-2xs px-1 py-0.5 min-w-[2rem]'
    : 'text-xs px-1.5 py-0.5 min-w-[2.25rem]'
  return (
    <span className={`tabular inline-flex items-center justify-center rounded font-bold text-white ${ratingColor(value)} ${cls}`}>
      {value != null ? value.toFixed(1) : '—'}
    </span>
  )
}
