import { useMemo, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, addMonths,
  isSameMonth, isSameDay, format, parseISO,
} from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMatchCalendar, dayKey } from '@/hooks/useMatchCalendar'
import { DayDots } from '@/components/calendar/DayDots'
import { MatchCard } from '@/components/match/MatchCard'
import { AppBar } from '@/components/layout/AppBar'
import { Button } from '@/components/ui/Button'
import { EmptyState, SectionLabel, Skeleton } from '@/components/ui/Card'

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

export function CalendarPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const initial = params.get('d')
  const [selected, setSelected] = useState<Date>(initial ? parseISO(initial) : new Date())
  const [month, setMonth] = useState<Date>(initial ? startOfMonth(parseISO(initial)) : startOfMonth(new Date()))

  const { byDay, loading } = useMatchCalendar(month)

  // La grilla arranca el lunes y completa las semanas de los bordes.
  const days = useMemo(() => {
    const from = startOfWeek(startOfMonth(month), { weekStartsOn: 1 })
    const to = endOfWeek(endOfMonth(month), { weekStartsOn: 1 })
    const out: Date[] = []
    for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
    return out
  }, [month])

  const selectedMatches = byDay[dayKey(selected)] ?? []
  const isPast = dayKey(selected) < dayKey(new Date())

  function pick(d: Date) {
    setSelected(d)
    setParams({ d: dayKey(d) }, { replace: true })
    if (!isSameMonth(d, month)) setMonth(startOfMonth(d))
  }

  return (
    <div>
      <AppBar>
        {/* Navegación del mes, pegada abajo de la barra */}
        <div className="flex items-center justify-between px-4 pb-2.5">
          <h2 className="text-sm font-semibold text-fg first-letter:uppercase">
            {format(month, 'MMMM yyyy', { locale: es })}
          </h2>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setMonth(addMonths(month, -1))}
              aria-label="Mes anterior"
              className="p-1.5 text-fg-muted hover:text-fg transition-colors"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={() => { const now = new Date(); setMonth(startOfMonth(now)); pick(now) }}
              className="text-xs text-fg-muted hover:text-fg px-2 transition-colors"
            >
              Hoy
            </button>
            <button
              onClick={() => setMonth(addMonths(month, 1))}
              aria-label="Mes siguiente"
              className="p-1.5 text-fg-muted hover:text-fg transition-colors"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </AppBar>

      <div className="px-2 pt-3">
        <div className="grid grid-cols-7 mb-1">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="text-center text-2xs uppercase text-fg-muted py-1">{d}</span>
          ))}
        </div>

        {/* Sin bordes de celda: solo los números sobre el canvas y el punto. */}
        <div className="grid grid-cols-7">
          {days.map(d => {
            const matches = byDay[dayKey(d)] ?? []
            const outside = !isSameMonth(d, month)
            const isSelected = isSameDay(d, selected)
            const isToday = isSameDay(d, new Date())
            return (
              <button
                key={d.toISOString()}
                onClick={() => pick(d)}
                className="flex flex-col items-center gap-1 py-2 rounded-lg hover:bg-surface-2 transition-colors"
                aria-label={format(d, "d 'de' MMMM", { locale: es })}
                aria-current={isToday ? 'date' : undefined}
              >
                <span
                  className={`tabular text-sm grid place-items-center h-8 w-8 rounded-full ${
                    isSelected ? 'bg-fg text-canvas font-semibold'
                    : isToday ? 'ring-1 ring-fg-muted/50 text-fg'
                    : outside ? 'text-fg-muted/45' : 'text-fg'
                  }`}
                >
                  {format(d, 'd')}
                </span>
                <DayDots matches={matches} />
              </button>
            )
          })}
        </div>
      </div>

      <div className="px-4 pt-5 pb-6 space-y-3">
        <SectionLabel>
          {format(selected, "EEEE d 'de' MMMM", { locale: es })}
        </SectionLabel>

        {loading ? (
          <Skeleton className="h-24" />
        ) : selectedMatches.length === 0 ? (
          <EmptyState
            title="No hay partidos este día."
            // Crear uno solo tiene sentido de hoy en adelante.
            action={isPast ? undefined : (
              <Button size="sm" onClick={() => navigate(`/matches/new?match_date=${dayKey(selected)}`)}>
                <Plus size={15} /> Crear partido acá
              </Button>
            )}
          />
        ) : (
          selectedMatches.map(m => <MatchCard key={m.id} match={m} showDate={false} />)
        )}
      </div>
    </div>
  )
}
