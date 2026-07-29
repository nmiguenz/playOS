import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronRight } from 'lucide-react'
import { SlotMeter } from '@/components/ui/SlotMeter'
import { formatTime } from '@/utils/formatters'
import { dayState, type CalendarMatch } from '@/hooks/useMatchCalendar'

// Una palabra por estado, con el mismo vocabulario que usan los botones.
const STATE_LABEL: Record<string, string> = {
  vivo: 'En vivo',
  pendiente: 'Te falta responder',
  vas: 'Vas',
  jugado: 'Jugado',
  otro: 'Abierto',
}

const STATE_CLASS: Record<string, string> = {
  vivo: 'text-live',
  pendiente: 'text-attention',
  vas: 'text-accent',
  jugado: 'text-fg-muted',
  otro: 'text-fg-muted',
}

interface Props {
  match: CalendarMatch
  /** Muestra el día además de la hora (en el calendario ya se sabe el día). */
  showDate?: boolean
}

export function MatchCard({ match, showDate = true }: Props) {
  const navigate = useNavigate()
  const state = dayState(match)
  const live = match.status === 'in_progress'

  return (
    <button
      onClick={() => navigate(live ? `/matches/${match.id}/live` : `/matches/${match.id}`)}
      className="w-full text-left rounded-card border border-border bg-surface p-3.5 hover:border-fg-muted/40 transition-colors"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="tabular text-2xs text-fg-muted uppercase">
            {showDate && `${format(parseISO(match.match_date), "EEE d MMM", { locale: es })} · `}
            {formatTime(match.start_time)}
          </p>
          <p className="text-sm font-semibold text-fg truncate mt-0.5">
            {match.eventName ?? match.location_name ?? 'Partido'}
          </p>
          <p className="text-xs text-fg-muted truncate">
            {match.eventName ? (match.location_name ?? match.location_address ?? '') : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`text-2xs font-semibold ${STATE_CLASS[state]}`}>
            {STATE_LABEL[state]}
          </span>
          <ChevronRight size={15} className="text-fg-muted" />
        </div>
      </div>

      {match.status !== 'finished' && match.status !== 'cancelled' && (
        <SlotMeter
          className="mt-3"
          confirmed={match.confirmedCount}
          waitlist={match.waitlistCount}
          total={match.total_slots}
        />
      )}
    </button>
  )
}
