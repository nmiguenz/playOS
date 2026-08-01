import { Sparkles } from 'lucide-react'
import { SectionLabel } from '@/components/ui/Card'
import { teamName } from '@/utils/formations'
import { bibPair } from '@/utils/bibs'
import { Bib } from '@/components/ui/Bib'
import { participantShortName, participantInitials, participantPhoto } from '@/utils/participants'
import { positionAbbr } from '@/utils/formatters'
import type { EventInsights } from '@/utils/eventInsights'
import type { MatchParticipantWithUser, MatchWithDetails } from '@/types/app.types'

const TOP_N = 3
const MIN_MATCHES_FOR_EXPECTATION = 3

const POSITIONS = ['goalkeeper', 'defender', 'midfielder', 'forward'] as const

interface Props {
  match: MatchWithDetails
  participants: MatchParticipantWithUser[]
  confirmed: MatchParticipantWithUser[]
  insights: EventInsights
  playedMap: Record<string, number>
  /** Si hay armado equilibrado, el balance lo muestra el panel de la cancha. */
  hasBalancedPanel: boolean
}

/** Lo que el historial del evento dice sobre el partido que se viene. */
export function MatchPrevia({
  match, participants, confirmed, insights, playedMap, hasBalancedPanel,
}: Props) {
  const userById = (uid: string) => participants.find(p => p.user_id === uid)
  const bibs = bibPair(match)

  const posCounts: Record<string, number> = { goalkeeper: 0, defender: 0, midfielder: 0, forward: 0 }
  for (const p of confirmed) {
    const pos = p.users?.general_position
    if (pos && pos in posCounts) posCounts[pos]++
  }

  const teamsFormed = confirmed.some(p => p.team === 'A' || p.team === 'B')
  const teamA = confirmed.filter(p => p.team === 'A' && p.user_id)
  const teamB = confirmed.filter(p => p.team === 'B' && p.user_id)

  const ptsOf = (uid: string) => insights.eventPointsByUser[uid] ?? 0
  const ratingOf = (uid: string) => insights.ratingAvgByUser[uid] ?? null
  const goalsOf = (uid: string) => insights.scorers.find(s => s.user_id === uid)?.goals ?? 0

  const avgFor = (rows: typeof teamA) => {
    const vs = rows.map(p => insights.ratingAvgByUser[p.user_id!]).filter(v => v != null)
    return vs.length > 0 ? vs.reduce((s, v) => s + v, 0) / vs.length : null
  }
  const ptsFor = (rows: typeof teamA) => rows.reduce((s, p) => s + ptsOf(p.user_id!), 0)

  const topScorers = insights.scorers.slice(0, TOP_N)
  const topFiguras = insights.figuras.slice(0, TOP_N)

  // Cara a cara: el mejor de cada equipo si ya están armados; si no, el top-2
  // de la tabla (puntos, después rating, después PJ).
  const ranked = confirmed.filter(p => p.user_id).sort((a, b) => {
    if (ptsOf(b.user_id!) !== ptsOf(a.user_id!)) return ptsOf(b.user_id!) - ptsOf(a.user_id!)
    const ra = ratingOf(a.user_id!) ?? -1, rb = ratingOf(b.user_id!) ?? -1
    if (rb !== ra) return rb - ra
    return (playedMap[b.user_id!] ?? 0) - (playedMap[a.user_id!] ?? 0)
  })
  const duelA = teamsFormed ? ranked.find(p => p.team === 'A') : ranked[0]
  const duelB = teamsFormed ? ranked.find(p => p.team === 'B') : ranked[1]

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-1.5">
        <Sparkles size={15} className="text-fg-muted" />
        <SectionLabel>La previa</SectionLabel>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-card border border-border bg-surface p-3">
          <SectionLabel>Expectativa</SectionLabel>
          {insights.avgGoalsPerMatch != null && insights.totalFinishedMatches >= MIN_MATCHES_FOR_EXPECTATION ? (
            <>
              <p className="tabular text-lg font-semibold text-fg mt-1 leading-none">
                {insights.avgGoalsPerMatch.toFixed(1)}
              </p>
              <p className="text-2xs text-fg-muted mt-1">
                goles por partido · {insights.totalFinishedMatches} jugados
              </p>
            </>
          ) : (
            <p className="text-xs text-fg-muted mt-1">Pocos partidos todavía.</p>
          )}
        </div>

        <div className="rounded-card border border-border bg-surface p-3">
          <SectionLabel>Plantel</SectionLabel>
          <div className="mt-1.5 grid grid-cols-4 gap-1">
            {POSITIONS.map(pos => (
              <div key={pos} className="text-center">
                <p className="tabular text-sm font-semibold text-fg leading-none">{posCounts[pos]}</p>
                <p className="text-2xs text-fg-muted mt-0.5">{positionAbbr(pos)}</p>
              </div>
            ))}
          </div>
          {posCounts.goalkeeper === 0 && (
            <p className="text-2xs text-attention mt-1.5">Falta un arquero.</p>
          )}
        </div>
      </div>

      {(topScorers.length > 0 || topFiguras.length > 0) && (
        <div className="grid grid-cols-2 gap-2">
          <RankList
            label="Goleadores"
            empty="Sin goles aún."
            rows={topScorers.map(s => ({
              key: s.user_id,
              name: userById(s.user_id) ? participantShortName(userById(s.user_id)!) : '—',
              value: String(s.goals),
            }))}
          />
          <RankList
            label="Figuras"
            empty="Faltan votos."
            rows={topFiguras.map(f => ({
              key: f.user_id,
              name: userById(f.user_id) ? participantShortName(userById(f.user_id)!) : '—',
              value: f.avg.toFixed(1),
            }))}
          />
        </div>
      )}

      {duelA?.user_id && duelB?.user_id && (
        <div className="rounded-card border border-border bg-surface p-3">
          <SectionLabel>
            Cara a cara · {teamsFormed ? 'el mejor de cada equipo' : 'top 2 del evento'}
          </SectionLabel>

          <div className="flex items-center gap-2 mt-3 mb-3">
            <Duelist p={duelA} />
            <span className="tabular text-2xs text-fg-muted shrink-0">VS</span>
            <Duelist p={duelB} align="right" />
          </div>

          <div className="space-y-1.5">
            {[
              { label: 'Valoración', a: ratingOf(duelA.user_id) ?? 0, b: ratingOf(duelB.user_id) ?? 0, fmt: (n: number) => (n > 0 ? n.toFixed(1) : '—') },
              { label: 'Goles', a: goalsOf(duelA.user_id), b: goalsOf(duelB.user_id), fmt: (n: number) => `${n}` },
              { label: 'Puntos', a: ptsOf(duelA.user_id), b: ptsOf(duelB.user_id), fmt: (n: number) => `${n}` },
            ].map(r => (
              <div key={r.label} className="grid grid-cols-3 items-center">
                <span className={`tabular text-xs text-left ${r.a >= r.b ? 'text-accent font-semibold' : 'text-fg-muted'}`}>
                  {r.fmt(r.a)}
                </span>
                <span className="text-2xs text-center text-fg-muted">{r.label}</span>
                <span className={`tabular text-xs text-right ${r.b >= r.a ? 'text-accent font-semibold' : 'text-fg-muted'}`}>
                  {r.fmt(r.b)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {teamsFormed && !hasBalancedPanel && (
        <div className="rounded-card border border-border bg-surface p-3">
          <SectionLabel>Balance de equipos</SectionLabel>
          <div className="grid grid-cols-2 gap-3 mt-2">
            {([['A', teamA], ['B', teamB]] as const).map(([side, rows]) => {
              const avg = avgFor(rows)
              return (
                <div key={side} className={side === 'B' ? 'text-right' : ''}>
                  <p className={`flex items-center gap-1 text-xs font-semibold text-fg ${side === 'B' ? 'justify-end' : ''}`}>
                    <Bib bib={side === 'A' ? bibs.a : bibs.b} size="xs" />
                    <span className="truncate">{teamName(side, match)}</span>
                  </p>
                  <p className="text-xs text-fg-muted mt-0.5">
                    <span className="tabular text-fg">{avg != null ? avg.toFixed(1) : '—'}</span> de valoración
                  </p>
                  <p className="text-xs text-fg-muted">
                    <span className="tabular text-fg">{ptsFor(rows)}</span> puntos
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

function RankList({ label, rows, empty }: {
  label: string
  rows: { key: string; name: string; value: string }[]
  empty: string
}) {
  return (
    <div className="rounded-card border border-border bg-surface p-3">
      <SectionLabel>{label}</SectionLabel>
      {rows.length > 0 ? (
        <ul className="mt-1.5 space-y-1">
          {rows.map(r => (
            <li key={r.key} className="flex items-center justify-between gap-2">
              <span className="text-xs text-fg truncate">{r.name}</span>
              <span className="tabular text-xs font-semibold text-fg shrink-0">{r.value}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-fg-muted mt-1">{empty}</p>
      )}
    </div>
  )
}

function Duelist({ p, align = 'left' }: { p: MatchParticipantWithUser; align?: 'left' | 'right' }) {
  const photo = participantPhoto(p)
  return (
    <div className={`flex items-center gap-2 min-w-0 flex-1 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}>
      <span className="h-9 w-9 rounded-full overflow-hidden bg-surface-2 border border-border grid place-items-center shrink-0">
        {photo
          ? <img src={photo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          : <span className="text-2xs font-bold text-fg-muted">{participantInitials(p)}</span>}
      </span>
      <span className="text-xs font-semibold text-fg truncate">{participantShortName(p)}</span>
    </div>
  )
}
