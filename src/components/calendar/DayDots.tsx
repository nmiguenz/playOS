import { dayState, type CalendarMatch, type DayState } from '@/hooks/useMatchCalendar'

const DOT: Record<DayState, string> = {
  vas: 'bg-accent',
  pendiente: 'bg-attention',
  vivo: 'bg-live animate-pulse',
  jugado: 'bg-fg-muted/45',
  otro: 'bg-fg-muted/45',
}

/** Hasta 3 puntos por día: más que eso se vuelve ruido. */
export function DayDots({ matches }: { matches: CalendarMatch[] }) {
  if (matches.length === 0) return <span className="block h-1.5" />
  return (
    <span className="flex items-center justify-center gap-[3px] h-1.5">
      {matches.slice(0, 3).map(m => (
        <span key={m.id} className={`h-1.5 w-1.5 rounded-full ${DOT[dayState(m)]}`} />
      ))}
    </span>
  )
}
