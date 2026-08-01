import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { Goal, Star } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SectionLabel, EmptyState } from '@/components/ui/Card'
import { SectionHeader } from '@/components/ui/SectionHeader'
import { SlabButton } from '@/components/ui/Slab'
import { Bib } from '@/components/ui/Bib'
import { MatchSlab } from '@/components/match/MatchSlab'
import { useLiveGoals } from '@/hooks/useLiveGoals'
import { PlayerAvatar } from './PlayerAvatar'
import { RatingBadge } from '@/components/ui/RatingBadge'
import { initialLastName } from '@/utils/participants'
import { formatTime } from '@/utils/formatters'
import { teamName } from '@/utils/formations'
import { bibPair } from '@/utils/bibs'
import { parseFinalScore } from '@/utils/matchStats'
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
  /** Los partidos del evento, del más nuevo al más viejo. */
  matches: Match[]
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
  members, standings, summary, upcomingMatch, matches, upcomingSlots,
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
  // Los goles del que se está jugando. Sin partido en curso no consulta nada.
  const liveData = useLiveGoals(live ? upcomingMatch!.id : null)

  // Los primeros de la tabla y los últimos partidos, asomados en la portada.
  const topPlayers = [...members]
    .sort((a, b) => b.points - a.points)
    .slice(0, 4)
    .map(member => ({ member }))
  const recentMatches = matches.filter(m => m.status === 'finished').slice(0, 3)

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

      {/* Lo que se está jugando, o lo que se viene. Mismo lugar, misma pieza:
          mientras no haya nadie en cancha, muestra el próximo. */}
      <section className="space-y-2">
        <SectionHeader title={live ? 'En vivo' : 'Próximo partido'} />
        {upcomingMatch ? (
          <MatchSlab
            match={upcomingMatch}
            eyebrow={`${format(parseISO(upcomingMatch.match_date), 'EEE d MMM', { locale: es })} · ${formatTime(upcomingMatch.start_time)}`}
            foot={upcomingMatch.location_name ?? upcomingMatch.location_address ?? 'Cancha a confirmar'}
            live={live ? liveData : null}
            slots={upcomingSlots ? { ...upcomingSlots, total: upcomingMatch.total_slots } : null}
            onOpen={() => navigate(`/matches/${upcomingMatch.id}`)}
          >
            {live && (
              <SlabButton onClick={() => navigate(`/matches/${upcomingMatch.id}/live`)}>
                Ver el partido en vivo
              </SlabButton>
            )}
          </MatchSlab>
        ) : (
          <EmptyState
            title={isFinished
              ? 'Este evento ya no juega más partidos.'
              : 'No hay ningún partido programado.'}
            action={canCreateMatch
              ? <Button size="sm" onClick={onCreateMatch}>Crear el próximo</Button>
              : undefined}
          />
        )}
      </section>

      {/* La tabla, asomada: los primeros y el atajo al resto */}
      {topPlayers.length > 0 && (
        <section className="space-y-2">
          <SectionHeader title="Tabla" action={{ label: 'Ver todos', onClick: () => onTab('posiciones') }} />
          <div className="rounded-card border border-border bg-surface overflow-hidden">
            {topPlayers.map((p, i) => (
              <button
                key={p.member.id}
                onClick={() => onPlayer(p.member.users)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 border-b border-border last:border-0 hover:bg-surface-2 transition-colors"
              >
                <span className="tabular text-2xs text-fg-muted w-4">{i + 1}</span>
                <PlayerAvatar user={p.member.users} size={26} />
                <span className="text-sm text-fg truncate flex-1 text-left">
                  {initialLastName(p.member.users)}
                </span>
                <span className="tabular text-sm font-bold text-fg">{p.member.points}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Los últimos partidos, con el atajo a la lista completa */}
      {recentMatches.length > 0 && (
        <section className="space-y-2">
          <SectionHeader title="Últimos partidos" action={{ label: 'Ver todos', onClick: () => onTab('partidos') }} />
          <div className="rounded-card border border-border bg-surface overflow-hidden">
            {recentMatches.map(m => {
              const score = parseFinalScore(m.final_score)
              const bibs = bibPair(m)
              return (
                <button
                  key={m.id}
                  onClick={() => navigate(`/matches/${m.id}`)}
                  className="w-full flex items-stretch gap-3 px-3 py-2.5 border-b border-border last:border-0 hover:bg-surface-2 transition-colors"
                >
                  <span className="tabular flex flex-col items-center justify-center w-12 shrink-0 border-r border-border pr-2 text-2xs text-fg-muted">
                    {format(parseISO(m.match_date), 'd MMM', { locale: es })}
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className={`flex items-center gap-1.5 text-xs ${m.winning_team === 'A' ? 'text-fg font-semibold' : 'text-fg-muted'}`}>
                      <Bib bib={bibs.a} size="xs" /><span className="truncate">{teamName('A', m)}</span>
                    </span>
                    <span className={`flex items-center gap-1.5 text-xs ${m.winning_team === 'B' ? 'text-fg font-semibold' : 'text-fg-muted'}`}>
                      <Bib bib={bibs.b} size="xs" /><span className="truncate">{teamName('B', m)}</span>
                    </span>
                  </span>
                  <span className="tabular flex flex-col items-center justify-center w-5 shrink-0 text-xs font-bold gap-0.5">
                    <span className={m.winning_team === 'A' ? 'text-fg' : 'text-fg-muted'}>{score?.a ?? '–'}</span>
                    <span className={m.winning_team === 'B' ? 'text-fg' : 'text-fg-muted'}>{score?.b ?? '–'}</span>
                  </span>
                </button>
              )
            })}
          </div>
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

    </div>
  )
}

function pct(n: number, total: number): string {
  if (total <= 0) return '—'
  return `${Math.round((n / total) * 100)}%`
}
