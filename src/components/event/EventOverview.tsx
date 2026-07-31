import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { Goal, Star, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SectionLabel, EmptyState } from '@/components/ui/Card'
import { SlotMeter } from '@/components/ui/SlotMeter'
import { PlayerAvatar } from './PlayerAvatar'
import { RatingBadge } from '@/components/ui/RatingBadge'
import { initialLastName } from '@/utils/participants'
import { formatTime } from '@/utils/formatters'
import type { EventMember } from '@/types/app.types'
import type { EventStandings, EventSummary, EventTab } from './types'
import type { Database } from '@/types/database.types'

type Match = Database['public']['Tables']['matches']['Row']

const MIN_VOTES_FIGURA = 3

interface Props {
  members: EventMember[]
  standings: EventStandings | null
  summary: EventSummary | null
  upcomingMatch: Match | undefined
  /** Cupos del próximo partido, para el marcador. */
  upcomingSlots: { confirmed: number; waitlist: number } | null
  /** Un evento finalizado está archivado: no acepta partidos nuevos. */
  canCreateMatch: boolean
  isFinished: boolean
  onCreateMatch: () => void
  onPlayer: (u: EventMember['users']) => void
  onTab: (t: EventTab) => void
}

/**
 * La portada del evento: lo que se viene primero, después los destacados y los
 * números. Las listas largas viven en sus pestañas.
 */
export function EventOverview({
  members, standings, summary, upcomingMatch, upcomingSlots,
  canCreateMatch, isFinished, onCreateMatch, onPlayer, onTab,
}: Props) {
  const navigate = useNavigate()
  const byId = (uid: string) => members.find(m => m.user_id === uid)

  // Figura: mejor promedio con un mínimo de votos que lo respalde.
  let figura: { member: EventMember; avg: number } | null = null
  if (standings) {
    for (const [uid, r] of Object.entries(standings.ratingMap)) {
      if (r.count < MIN_VOTES_FIGURA) continue
      const m = byId(uid)
      if (!m) continue
      const avg = r.sum / r.count
      if (!figura || avg > figura.avg) figura = { member: m, avg }
    }
  }

  const topScorer = summary?.topScorers[0]
  const goleador = topScorer ? byId(topScorer.user_id) : undefined
  const live = upcomingMatch?.status === 'in_progress'

  return (
    <div className="px-4 py-5 space-y-7">

      {isFinished && (
        <div className="rounded-card border border-border bg-surface px-4 py-3">
          <p className="text-sm font-medium text-fg">Evento finalizado</p>
          <p className="text-xs text-fg-muted mt-0.5">
            Queda como historial: se pueden ver los partidos y la tabla, pero no se crean partidos nuevos.
          </p>
        </div>
      )}

      {/* Lo que se viene */}
      <section>
        <SectionLabel>{live ? 'Jugándose ahora' : 'Próximo partido'}</SectionLabel>
        {upcomingMatch ? (
          <>
            <p className="tabular text-2xs uppercase tracking-wider text-fg-muted mt-2">
              {format(parseISO(upcomingMatch.match_date), 'EEE d MMM', { locale: es })} · {formatTime(upcomingMatch.start_time)}
            </p>
            <p className="text-base font-semibold text-fg mt-0.5 truncate">
              {upcomingMatch.location_name ?? upcomingMatch.location_address ?? 'Cancha a confirmar'}
            </p>

            {upcomingSlots && upcomingMatch.total_slots > 0 && !live && (
              <SlotMeter
                className="mt-3"
                confirmed={upcomingSlots.confirmed}
                waitlist={upcomingSlots.waitlist}
                total={upcomingMatch.total_slots}
              />
            )}

            <Button
              full
              className="mt-4"
              onClick={() => navigate(live ? `/matches/${upcomingMatch.id}/live` : `/matches/${upcomingMatch.id}`)}
            >
              {live ? 'Ver el partido en vivo' : 'Ver partido'}
            </Button>
          </>
        ) : (
          <div className="mt-2">
            <EmptyState
              title={isFinished
                ? 'Este evento ya no juega más partidos.'
                : 'No hay ningún partido programado.'}
              action={canCreateMatch
                ? <Button size="sm" onClick={onCreateMatch}>Crear el próximo</Button>
                : undefined}
            />
          </div>
        )}
      </section>

      {/* Los que se destacan */}
      {(figura || goleador) && (
        <section className="grid grid-cols-2 gap-2">
          {figura && (
            <button
              onClick={() => onPlayer(figura!.member.users)}
              className="rounded-card border border-border bg-surface p-3 text-left hover:border-fg-muted/40 transition-colors"
            >
              <div className="flex items-center gap-1 text-fg-muted mb-2">
                <Star size={12} />
                <SectionLabel>Figura</SectionLabel>
              </div>
              <div className="flex items-center gap-2">
                <PlayerAvatar user={figura.member.users} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-fg truncate">
                    {initialLastName(figura.member.users)}
                  </p>
                </div>
                <RatingBadge value={figura.avg} size="sm" />
              </div>
            </button>
          )}
          {goleador && topScorer && (
            <button
              onClick={() => onPlayer(goleador.users)}
              className="rounded-card border border-border bg-surface p-3 text-left hover:border-fg-muted/40 transition-colors"
            >
              <div className="flex items-center gap-1 text-fg-muted mb-2">
                <Goal size={12} />
                <SectionLabel>Goleador</SectionLabel>
              </div>
              <div className="flex items-center gap-2">
                <PlayerAvatar user={goleador.users} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-fg truncate">
                    {initialLastName(goleador.users)}
                  </p>
                </div>
                <span className="tabular text-sm font-bold text-fg shrink-0">{topScorer.goals}</span>
              </div>
            </button>
          )}
        </section>
      )}

      {/* Los números del evento */}
      {summary && summary.finishedCount > 0 && (
        <section>
          <SectionLabel className="mb-2">Números del evento</SectionLabel>
          <div className="grid grid-cols-4 gap-2">
            {[
              { v: String(summary.finishedCount), l: 'Jugados' },
              { v: summary.avgGoals != null ? summary.avgGoals.toFixed(1) : '—', l: 'Goles/PJ' },
              { v: pct(summary.winA, summary.finishedCount), l: 'Gana local' },
              { v: pct(summary.winDraw, summary.finishedCount), l: 'Empates' },
            ].map(k => (
              <div key={k.l} className="rounded-card border border-border bg-surface py-3 text-center">
                <p className="tabular text-base font-semibold text-fg leading-none">{k.v}</p>
                <p className="text-2xs text-fg-muted mt-1">{k.l}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Las listas viven en sus pestañas */}
      <section className="space-y-2">
        {([
          ['partidos', 'Partidos', summary ? `${summary.finishedCount} jugados` : null],
          ['posiciones', 'Tabla de posiciones', `${members.length} jugadores`],
        ] as const).map(([key, label, hint]) => (
          <button
            key={key}
            onClick={() => onTab(key)}
            className="w-full rounded-card border border-border bg-surface px-4 py-3.5 flex items-center gap-3 hover:border-fg-muted/40 transition-colors"
          >
            <span className="text-sm font-medium text-fg flex-1 text-left">{label}</span>
            {hint && <span className="tabular text-2xs text-fg-muted">{hint}</span>}
            <ChevronRight size={16} className="text-fg-muted" />
          </button>
        ))}
      </section>
    </div>
  )
}

function pct(n: number, total: number): string {
  if (total <= 0) return '—'
  return `${Math.round((n / total) * 100)}%`
}
