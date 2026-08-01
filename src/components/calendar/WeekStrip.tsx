import { useNavigate } from 'react-router-dom'
import { startOfWeek, addDays, isSameDay, format } from 'date-fns'
import { es } from 'date-fns/locale'
import { CalendarDays } from 'lucide-react'
import { DayDots } from '@/components/calendar/DayDots'
import { dayKey, type CalendarMatch } from '@/hooks/useMatchCalendar'

interface Props {
  byDay: Record<string, CalendarMatch[]>
}

/**
 * La semana de un vistazo: dónde hay partido y qué día es hoy.
 *
 * El mes arriba y el atajo al calendario completo a la derecha; abajo los siete
 * días, con el de hoy en una píldora llena. Los puntos de color son el motivo
 * de que la tira exista: sin ellos son siete números sueltos.
 */
export function WeekStrip({ byDay }: Props) {
  const navigate = useNavigate()
  const today = new Date()
  const start = startOfWeek(today, { weekStartsOn: 1 }) // la semana futbolera arranca el lunes
  const month = format(start, 'LLLL yyyy', { locale: es })

  return (
    <div>
      <div className="flex items-center justify-between px-1 mb-1.5">
        <p className="text-sm font-semibold text-fg first-letter:uppercase">{month}</p>
        <button
          onClick={() => navigate('/calendar')}
          aria-label="Ver el calendario"
          className="p-1 text-fg-muted hover:text-fg transition-colors"
        >
          <CalendarDays size={17} strokeWidth={1.8} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(start, i)
          const matches = byDay[dayKey(d)] ?? []
          const isToday = isSameDay(d, today)
          return (
            <button
              key={i}
              onClick={() => navigate(`/calendar?d=${dayKey(d)}`)}
              className={`flex flex-col items-center gap-1 py-2 rounded-xl transition-colors ${
                isToday ? 'bg-slab text-on-slab' : 'hover:bg-surface-2'
              }`}
            >
              <span className={`text-2xs uppercase ${isToday ? 'text-on-slab/70' : 'text-fg-muted'}`}>
                {format(d, 'EEEEE', { locale: es })}
              </span>
              <span className={`tabular text-sm font-semibold ${isToday ? 'text-on-slab' : 'text-fg'}`}>
                {format(d, 'd')}
              </span>
              <DayDots matches={matches} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
