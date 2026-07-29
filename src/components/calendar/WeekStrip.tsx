import { useNavigate } from 'react-router-dom'
import { startOfWeek, addDays, isSameDay, format } from 'date-fns'
import { es } from 'date-fns/locale'
import { DayDots } from '@/components/calendar/DayDots'
import { dayKey, type CalendarMatch } from '@/hooks/useMatchCalendar'

interface Props {
  byDay: Record<string, CalendarMatch[]>
}

/** La semana de un vistazo: dónde hay partido y qué día es hoy. */
export function WeekStrip({ byDay }: Props) {
  const navigate = useNavigate()
  const today = new Date()
  const start = startOfWeek(today, { weekStartsOn: 1 }) // la semana futbolera arranca el lunes

  return (
    <div className="grid grid-cols-7 gap-1">
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i)
        const matches = byDay[dayKey(d)] ?? []
        const isToday = isSameDay(d, today)
        return (
          <button
            key={i}
            onClick={() => navigate(`/calendar?d=${dayKey(d)}`)}
            className="flex flex-col items-center gap-1.5 py-2 rounded-lg hover:bg-surface-2 transition-colors"
          >
            <span className="text-2xs uppercase text-fg-muted">
              {format(d, 'EEEEE', { locale: es })}
            </span>
            <span
              className={`tabular text-sm grid place-items-center h-7 w-7 rounded-full ${
                isToday ? 'bg-fg text-canvas font-semibold' : 'text-fg'
              }`}
            >
              {format(d, 'd')}
            </span>
            <DayDots matches={matches} />
          </button>
        )
      })}
    </div>
  )
}
