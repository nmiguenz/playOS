import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { Goal, Star } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SectionLabel } from '@/components/ui/Card'
import { GoalTimeline } from '@/components/match/GoalTimeline'
import { ScoreEvolution } from '@/components/match/ScoreEvolution'
import { TeamRatings, type TeamRatingEntry } from '@/components/match/TeamRatings'
import { PointsInfoButton } from '@/components/points/PointsInfoModal'
import { teamName } from '@/utils/formations'
import { bibPair } from '@/utils/bibs'
import { Bib } from '@/components/ui/Bib'
import { participantFullName, participantInitials, participantPhoto } from '@/utils/participants'
import type { PointsBreakdown } from '@/utils/points'
import { votesToReveal, type ScorerLine } from '@/utils/matchStats'
import type { MatchParticipantWithUser, MatchWithDetails } from '@/types/app.types'
import type { Database } from '@/types/database.types'

type GoalRow = Database['public']['Tables']['goals']['Row']

export interface MatchResultData {
  finalA: number
  finalB: number
  scorers: ScorerLine[]
  topScorerLines: ScorerLine[]
  mvps: { participant: MatchParticipantWithUser; avg: number; count: number }[]
  goals: GoalRow[]
  pointsRows: { p: MatchParticipantWithUser; bd: PointsBreakdown }[]
  teamARatings: TeamRatingEntry[]
  teamBRatings: TeamRatingEntry[]
  /** Votantes habilitados y cuántos votaron: el MVP se revela pasado el 50%. */
  eligible: number
  votedCount: number
  /** Quórum del partido, el mismo con el que se calcula `revealed`. */
  quorumPct: number
  revealed: boolean
  iAmEligibleVoter: boolean
  votingOpen: boolean
  iHaveVoted: boolean
  /** Cuándo cierra la votación. null = no se sabe cuándo terminó el partido. */
  votingClosesAt: Date | null
}

interface Props {
  match: MatchWithDetails
  data: MatchResultData
  onOpenVoting: () => void
}

/** Qué pasó en el partido: resultado, destacados, goles, puntos y valoraciones. */
export function MatchResult({ match, data, onOpenVoting }: Props) {
  const {
    finalA, finalB, scorers, topScorerLines, mvps, goals, pointsRows,
    teamARatings, teamBRatings, eligible, votedCount, quorumPct, revealed,
    iAmEligibleVoter, votingOpen, iHaveVoted, votingClosesAt,
  } = data

  // Cuántos votos faltan para revelar. Sale de matchStats y no de una cuenta
  // acá: es la misma regla que decide `revealed`, así que no puede prometer un
  // número que después no revele nada.
  const missingVotes = votesToReveal(votedCount, eligible, quorumPct)

  const nameA = teamName('A', match)
  const nameB = teamName('B', match)
  const bibs = bibPair(match)

  return (
    <div className="space-y-5">
      {/* Resultado. El ganador se marca con un subrayado, no con color. */}
      <div className="rounded-card border border-border bg-surface p-4">
        <div className="flex items-center gap-3">
          <span className={`flex-1 text-right text-sm font-semibold truncate pb-1 ${
            match.winning_team === 'A' ? 'text-fg border-b-2 border-accent' : 'text-fg-muted'
          }`}>
            {nameA}
          </span>
          <span className="tabular text-fg text-xl font-bold shrink-0">
            {finalA}<span className="text-fg-muted mx-1">-</span>{finalB}
          </span>
          <span className={`flex-1 text-left text-sm font-semibold truncate pb-1 ${
            match.winning_team === 'B' ? 'text-fg border-b-2 border-accent' : 'text-fg-muted'
          }`}>
            {nameB}
          </span>
        </div>
      </div>

      {/* Destacados del partido */}
      {(topScorerLines.length > 0 || mvps.length > 0 || eligible > 0) && (
        <div className="grid grid-cols-2 gap-2">
          {topScorerLines.length > 0 && (
            <Highlight
              icon={<Goal size={13} />}
              label={topScorerLines.length > 1 ? 'Goleadores' : 'Goleador'}
            >
              {topScorerLines.map(s => (
                <Figure
                  key={s.key}
                  photo={s.participant ? participantPhoto(s.participant) : null}
                  initials={s.participant ? participantInitials(s.participant) : '—'}
                  name={s.name}
                  detail={`${s.count} ${s.count === 1 ? 'gol' : 'goles'}`}
                />
              ))}
            </Highlight>
          )}

          {mvps.length > 0 ? (
            <Highlight
              icon={<Star size={13} />}
              label={mvps.length > 1 ? 'Figuras' : 'Figura'}
            >
              {mvps.map(m => (
                <Figure
                  key={m.participant.id}
                  photo={participantPhoto(m.participant)}
                  initials={participantInitials(m.participant)}
                  name={participantFullName(m.participant)}
                  detail={`${m.avg.toFixed(1)} · ${m.count} voto${m.count !== 1 ? 's' : ''}`}
                />
              ))}
            </Highlight>
          ) : eligible > 0 && (
            <Highlight icon={<Star size={13} />} label="Figura">
              <p className="text-xs text-fg-muted text-center leading-snug">
                {/* Cerrada la votación ya no se revela nunca: prometerlo igual
                    deja al partido esperando algo que no va a pasar. */}
                {votingOpen
                  ? `Falta${missingVotes === 1 ? '' : 'n'} ${missingVotes} voto${missingVotes === 1 ? '' : 's'} para revelar la figura.`
                  : votedCount === 0
                    ? 'Nadie votó este partido.'
                    : 'La votación cerró sin llegar a la mitad.'}
                <span className="tabular block mt-1">{votedCount} de {eligible}</span>
              </p>
            </Highlight>
          )}
        </div>
      )}

      {/* Quién convirtió, por equipo */}
      {scorers.length > 0 && (
        <div className="rounded-card border border-border bg-surface p-4">
          <SectionLabel className="mb-2">Goles</SectionLabel>
          <div className="grid grid-cols-2 gap-x-3">
            {([['A', nameA], ['B', nameB]] as const).map(([side, name]) => (
              <div key={side} className={side === 'B' ? 'text-right' : ''}>
                <p className={`flex items-center gap-1 text-2xs font-semibold mb-1.5 text-fg ${side === 'B' ? 'justify-end' : ''}`}>
                  <Bib bib={side === 'A' ? bibs.a : bibs.b} size="xs" />
                  <span className="truncate">{name}</span>
                </p>
                <div className="space-y-1">
                  {scorers.filter(s => s.team === side).map(s => (
                    <p key={s.key} className="text-xs text-fg">
                      {s.name}
                      {s.count > 1 && <span className="tabular text-fg-muted"> ×{s.count}</span>}
                      {s.minutes.length > 0 && (
                        <span className="tabular text-fg-muted block text-2xs">
                          {s.minutes.map(m => `${m}'`).join(' · ')}
                        </span>
                      )}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {goals.length > 0 && (
        <div className="rounded-card border border-border bg-surface p-4 space-y-4">
          <GoalTimeline goals={goals} totalMin={match.estimated_duration_minutes} teamAName={nameA} teamBName={nameB} bibs={bibs} finalA={finalA} finalB={finalB} />
          <ScoreEvolution goals={goals} totalMin={match.estimated_duration_minutes} teamAName={nameA} teamBName={nameB} bibs={bibs} />
        </div>
      )}

      {/* Puntos: la parte más "tabla", toda en mono */}
      {pointsRows.length > 0 && (
        <div className="rounded-card border border-border bg-surface overflow-hidden">
          <div className="flex items-center gap-1.5 px-4 pt-3 pb-2">
            <SectionLabel>Puntos del partido</SectionLabel>
            <PointsInfoButton />
          </div>
          <div className="grid grid-cols-[1fr_2.2rem_2rem_1.6rem_1.6rem_1.6rem_2rem_2.2rem] gap-x-1 px-3 py-1.5 border-y border-border">
            {['Jugador', 'PTS', 'ASI', 'G', 'E', 'P', 'GOL', 'FIG'].map((h, i) => (
              <span key={h} className={`text-2xs font-semibold text-fg-muted ${i === 0 ? '' : 'text-right'}`}>{h}</span>
            ))}
          </div>
          {pointsRows.map(({ p, bd }) => {
            const outcome = p.attendance_status === 'confirmed' && match.winning_team && p.team
              ? (match.winning_team === 'draw' ? 'E' : match.winning_team === p.team ? 'G' : 'P')
              : null
            const cell = (v: number | string) => (
              <span className="tabular text-xs text-right text-fg">{v}</span>
            )
            return (
              <div key={p.id} className="grid grid-cols-[1fr_2.2rem_2rem_1.6rem_1.6rem_1.6rem_2rem_2.2rem] gap-x-1 px-3 py-2 border-b border-border last:border-0 items-center">
                <span className="text-xs text-fg truncate">{participantFullName(p)}</span>
                <span className={`tabular text-xs text-right font-bold ${bd.total >= 0 ? 'text-accent' : 'text-live'}`}>
                  {bd.total > 0 ? `+${bd.total}` : bd.total}
                </span>
                {cell(bd.asist || (bd.penal ? bd.penal : '—'))}
                {cell(outcome === 'G' ? bd.resultado : '—')}
                {cell(outcome === 'E' ? bd.resultado : '—')}
                {cell(outcome === 'P' ? bd.resultado : '—')}
                {cell(bd.goleador || '—')}
                {cell(bd.mvp || '—')}
              </div>
            )
          })}
        </div>
      )}

      {/* Valoraciones, con el mismo umbral del 50% */}
      {eligible > 0 && (
        revealed ? (
          <div className="rounded-card border border-border bg-surface p-4">
            <TeamRatings teamAName={nameA} teamBName={nameB} teamA={teamARatings} teamB={teamBRatings} bibs={bibs} />
          </div>
        ) : (
          <div className="rounded-card border border-border bg-surface p-4 text-center">
            <p className="text-sm text-fg">
              {votingOpen
                ? `Falta${missingVotes === 1 ? '' : 'n'} ${missingVotes} voto${missingVotes === 1 ? '' : 's'} para que se muestren las valoraciones.`
                : votedCount === 0
                  ? 'Este partido quedó sin valoraciones.'
                  : 'La votación cerró sin llegar a la mitad, así que no se muestran.'}
            </p>
            <p className="tabular text-xs text-fg-muted mt-1">Votaron {votedCount} de {eligible}.</p>
          </div>
        )
      )}

      {iAmEligibleVoter && votingOpen && (
        iHaveVoted ? (
          <Button variant="ghost" full onClick={onOpenVoting}>Editar mis votos</Button>
        ) : (
          <Button full size="lg" onClick={onOpenVoting}>Valorar jugadores</Button>
        )
      )}
      {iAmEligibleVoter && votingOpen && votingClosesAt && (
        <p className="text-xs text-fg-muted text-center !mt-2">
          La votación cierra el {format(votingClosesAt, "EEEE 'a las' HH:mm", { locale: es })}.
        </p>
      )}

      {iAmEligibleVoter && !votingOpen && (
        <p className="text-sm text-fg-muted text-center">
          {iHaveVoted ? 'La votación cerró.' : 'La votación cerró. No llegaste a votar este partido.'}
        </p>
      )}
    </div>
  )
}

function Highlight({ icon, label, children }: {
  icon: React.ReactNode
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-card border border-border bg-surface p-3 flex flex-col">
      <div className="flex items-center justify-center gap-1 text-fg-muted mb-2.5">
        {icon}
        <SectionLabel>{label}</SectionLabel>
      </div>
      <div className="flex-1 flex flex-col justify-around gap-3">{children}</div>
    </div>
  )
}

function Figure({ photo, initials, name, detail }: {
  photo: string | null
  initials: string
  name: string
  detail: string
}) {
  return (
    <div className="flex flex-col items-center text-center gap-1.5">
      <span className="h-14 w-14 rounded-full overflow-hidden bg-surface-2 border border-border grid place-items-center">
        {photo
          ? <img src={photo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          : <span className="text-sm font-bold text-fg-muted">{initials}</span>}
      </span>
      <p className="text-sm font-semibold text-fg leading-tight">{name}</p>
      <p className="tabular text-xs text-fg-muted">{detail}</p>
    </div>
  )
}
