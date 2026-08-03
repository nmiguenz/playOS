import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { Goal, Star, ChevronRight } from 'lucide-react'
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

  // Los primeros de la tabla, asomados en la portada.
  const topPlayers = [...members].sort((a, b) => b.points - a.points).slice(0, 4)

  // El último resultado, que es la tarjeta de arriba a la izquierda.
  const lastMatch = matches.find(m => m.status === 'finished')
  const lastScore = lastMatch ? parseFinalScore(lastMatch.final_score) : null

  // Los que vienen después del que ya está arriba. Si no hay ninguno jugándose,
  // el de arriba ES el próximo, así que acá van los siguientes.
  const nextMatches = matches
    .filter(m => (m.status === 'created' || m.status === 'full') && m.id !== upcomingMatch?.id)
    .slice(0, 2)
    .reverse()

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

      {/* Arriba, el par de la referencia: el último resultado y el goleador. */}
      {(lastMatch || goleador) && (
        <section className="grid grid-cols-2 gap-2 items-stretch">
          {lastMatch ? (
            <button
              onClick={() => navigate(`/matches/${lastMatch.id}`)}
              className="rounded-card border border-border bg-surface p-3 text-left hover:border-fg-muted/40 transition-colors flex flex-col gap-2"
            >
              <SectionLabel>Último partido</SectionLabel>
              {([['A', lastScore?.a], ['B', lastScore?.b]] as const).map(([side, n]) => (
                <span key={side} className="flex items-center gap-1.5 min-w-0">
                  <Bib bib={side === 'A' ? bibPair(lastMatch).a : bibPair(lastMatch).b} size="xs" />
                  <span className={`text-xs truncate flex-1 ${
                    lastMatch.winning_team === side ? 'text-fg font-semibold' : 'text-fg-muted'
                  }`}>
                    {teamName(side, lastMatch)}
                  </span>
                  <span className={`tabular text-sm font-bold ${
                    lastMatch.winning_team === side ? 'text-fg' : 'text-fg-muted'
                  }`}>
                    {n ?? '–'}
                  </span>
                </span>
              ))}
            </button>
          ) : <span />}

          {goleador && topScorer && (
            <button
              onClick={() => onPlayer(goleador.users)}
              className="rounded-card bg-slab text-on-slab p-3 text-left flex flex-col gap-2"
            >
              <span className="flex items-center gap-1 text-on-slab/70">
                <Goal size={12} />
                <span className="text-2xs uppercase tracking-wider font-semibold">Goleador</span>
              </span>
              {/* Dos quintos para la cara, tres para el número y el nombre. */}
              <span className="flex items-center gap-2 flex-1">
                <span className="basis-2/5 shrink-0 flex justify-center">
                  <PlayerAvatar user={goleador.users} size={40} />
                </span>
                <span className="basis-3/5 min-w-0 flex flex-col">
                  <span className="tabular text-3xl font-bold leading-none">{topScorer.goals}</span>
                  <span className="text-2xs text-on-slab/70 truncate mt-1">
                    {initialLastName(goleador.users)}
                  </span>
                </span>
              </span>
            </button>
          )}
        </section>
      )}

      {/* La figura no está en la referencia, pero tampoco la queríamos perder. */}
      {figura && (
        <button
          onClick={() => onPlayer(figura!.member.users)}
          className="w-full rounded-card border border-border bg-surface px-3 py-2.5 flex items-center gap-2.5 hover:border-fg-muted/40 transition-colors"
        >
          <Star size={13} className="text-fg-muted shrink-0" />
          <SectionLabel>Figura</SectionLabel>
          <PlayerAvatar user={figura.member.users} size={24} />
          <span className="text-xs font-semibold text-fg truncate flex-1 text-left">
            {initialLastName(figura.member.users)}
          </span>
          <RatingBadge value={figura.avg} size="sm" />
        </button>
      )}

      {/* Los números del evento, justo debajo de la figura */}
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

      {/* La tabla, con las columnas de la referencia: ganados, empatados,
          perdidos y los puntos en negrita. */}
      {topPlayers.length > 0 && (
        <section className="space-y-2">
          <SectionHeader title="Tabla" action={{ label: 'Ver todos', onClick: () => onTab('posiciones') }} />
          <div className="rounded-card border border-border bg-surface overflow-hidden">
            <div className="grid grid-cols-[1rem_1fr_1.5rem_1.5rem_1.5rem_2rem] gap-x-1.5 px-3 py-1.5 border-b border-border">
              {['', 'Jugador', 'G', 'E', 'P', 'PTS'].map((h, i) => (
                <span key={h + i} className={`text-2xs font-semibold text-fg-muted ${i > 1 ? 'text-right' : ''}`}>{h}</span>
              ))}
            </div>
            {topPlayers.map((m, i) => {
              const r = standings?.resultsMap[m.user_id] ?? { g: 0, e: 0, p: 0 }
              return (
                <button
                  key={m.id}
                  onClick={() => onPlayer(m.users)}
                  className="w-full grid grid-cols-[1rem_1fr_1.5rem_1.5rem_1.5rem_2rem] gap-x-1.5 items-center px-3 py-2.5 border-b border-border last:border-0 hover:bg-surface-2 transition-colors"
                >
                  <span className="tabular text-2xs text-fg-muted">{i + 1}</span>
                  <span className="flex items-center gap-2 min-w-0">
                    <PlayerAvatar user={m.users} size={24} />
                    <span className="text-sm text-fg truncate">{initialLastName(m.users)}</span>
                  </span>
                  <span className="tabular text-xs text-fg-muted text-right">{r.g}</span>
                  <span className="tabular text-xs text-fg-muted text-right">{r.e}</span>
                  <span className="tabular text-xs text-fg-muted text-right">{r.p}</span>
                  <span className="tabular text-sm font-bold text-fg text-right">{m.points}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Los que vienen después del de arriba */}
      {nextMatches.length > 0 && (
        <section className="space-y-2">
          <SectionHeader title="Próximos partidos" action={{ label: 'Ver todos', onClick: () => onTab('partidos') }} />
          <div className="rounded-card border border-border bg-surface overflow-hidden">
            {nextMatches.map(m => {
              const bibs = bibPair(m)
              return (
                <button
                  key={m.id}
                  onClick={() => navigate(`/matches/${m.id}`)}
                  className="w-full flex items-center gap-2 px-3 py-3 border-b border-border last:border-0 hover:bg-surface-2 transition-colors"
                >
                  <span className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
                    <span className="text-xs text-fg truncate">{teamName('A', m)}</span>
                    <Bib bib={bibs.a} size="xs" />
                  </span>
                  <span className="tabular text-2xs text-fg-muted shrink-0 text-center leading-tight">
                    {formatTime(m.start_time)}
                    <span className="block text-fg-muted/70">
                      {format(parseISO(m.match_date), 'd MMM', { locale: es })}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 flex-1 min-w-0">
                    <Bib bib={bibs.b} size="xs" />
                    <span className="text-xs text-fg truncate">{teamName('B', m)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* El menú del evento. Las pestañas están ocultas en la portada
          (decisión D-026), así que esta es la puerta a las listas completas. */}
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
