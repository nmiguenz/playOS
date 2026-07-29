import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { MapPin, Clock } from 'lucide-react'
import { SlotMeter } from '@/components/ui/SlotMeter'
import { formatTime, formatDuration } from '@/utils/formatters'
import type { MatchWithDetails } from '@/types/app.types'

const STATUS: Record<string, { label: string; className: string }> = {
  created: { label: 'Abierto', className: 'text-accent' },
  full: { label: 'Completo', className: 'text-attention' },
  in_progress: { label: 'En vivo', className: 'text-live' },
  finished: { label: 'Jugado', className: 'text-fg-muted' },
  cancelled: { label: 'Cancelado', className: 'text-live' },
}

interface Props {
  match: MatchWithDetails
  /** Nombre del evento; si el partido es suelto, se usa la cancha como título. */
  eventName: string | null
  confirmedCount: number
  waitlistCount: number
}

/**
 * La ficha del partido: cuándo, dónde y cuánta gente hay.
 *
 * Los datos van en mono para que se lean como un marcador, y el estado es una
 * palabra al costado en vez de una píldora de color.
 */
export function MatchHero({ match, eventName, confirmedCount, waitlistCount }: Props) {
  const status = STATUS[match.status] ?? STATUS.created
  const isFinished = match.status === 'finished'
  const live = match.status === 'in_progress'
  const venue = match.location_name ?? match.location_address
  const title = eventName ?? match.location_name ?? 'Partido'

  const mapsHref = match.location_lat && match.location_lng
    ? `https://maps.google.com/?q=${match.location_lat},${match.location_lng}`
    : `https://maps.google.com/?q=${encodeURIComponent(match.location_address ?? match.location_name ?? '')}`

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <p className="tabular text-2xs uppercase tracking-wider text-fg-muted">
          {format(parseISO(match.match_date), 'EEE d MMM', { locale: es })} · {formatTime(match.start_time)}
        </p>
        <span className={`text-2xs font-semibold uppercase tracking-wider shrink-0 ${status.className}`}>
          {live && <span className="inline-block h-1.5 w-1.5 rounded-full bg-live animate-pulse mr-1 align-middle" />}
          {status.label}
        </span>
      </div>

      <h1 className="text-xl font-bold text-fg leading-tight mt-1">{title}</h1>

      {/* Si el título ya es la cancha, no se repite */}
      {venue && venue !== title && (
        <p className="text-sm text-fg-muted mt-0.5 truncate">{venue}</p>
      )}

      <div className="flex items-center gap-4 mt-2">
        <span className="tabular inline-flex items-center gap-1 text-xs text-fg-muted">
          <Clock size={13} />
          {isFinished && match.duration_played_seconds != null
            ? `${formatDuration(match.duration_played_seconds)} jugados`
            : `${match.estimated_duration_minutes} min`}
        </span>
        {venue && (
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
          >
            <MapPin size={13} /> Cómo llegar
          </a>
        )}
      </div>

      {/* Los cupos importan mientras el partido esté por jugarse */}
      {!isFinished && match.status !== 'cancelled' && match.total_slots > 0 && (
        <SlotMeter
          className="mt-4"
          confirmed={confirmedCount}
          waitlist={waitlistCount}
          total={match.total_slots}
        />
      )}
    </section>
  )
}
