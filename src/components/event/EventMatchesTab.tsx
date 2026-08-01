import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import type { Database } from '@/types/database.types'
import { teamName } from '@/utils/formations'
import { bibPair } from '@/utils/bibs'
import { Bib } from '@/components/ui/Bib'
import { parseFinalScore } from '@/utils/matchStats'
import { useLiveScores } from '@/hooks/useLiveScores'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/Card'

type Match = Database['public']['Tables']['matches']['Row']

interface Props {
  matches: Match[]
  /** Un evento finalizado está archivado: no acepta partidos nuevos. */
  canCreateMatch: boolean
  onCreateMatch: () => void
}

function shortDate(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00')
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yy = String(d.getFullYear()).slice(2)
  return `${dd}.${mm}.${yy}`
}

const STATE_LABEL: Record<string, string> = {
  created: 'Abierto',
  full: 'Completo',
  in_progress: 'En juego',
  finished: 'FT',
  cancelled: 'Cancelado',
}

export function EventMatchesTab({ matches, canCreateMatch, onCreateMatch }: Props) {
  const navigate = useNavigate()

  // `final_score` recién se escribe al cerrar el partido. Para uno en juego el
  // marcador sale de contar los goles, y se actualiza solo.
  const liveIds = useMemo(
    () => matches.filter(m => m.status === 'in_progress').map(m => m.id),
    [matches],
  )
  const liveScores = useLiveScores(liveIds)

  return (
    <div className="px-4 py-4 space-y-3">
      {canCreateMatch && (
        <Button full onClick={onCreateMatch}>
          <Plus size={16} /> Crear partido
        </Button>
      )}

      {matches.length === 0 ? (
        <EmptyState title="Todavía no hay partidos en este evento." />
      ) : (
        <div className="rounded-card border border-border bg-surface overflow-hidden">
          {matches.map(m => {
            const score = parseFinalScore(m.final_score) ?? liveScores[m.id] ?? null
            const isLive = m.status === 'in_progress'
            const nameA = teamName('A', m)
            const nameB = teamName('B', m)
            const bibs = bibPair(m)
            const aWon = m.winning_team === 'A'
            const bWon = m.winning_team === 'B'
            return (
              <button
                key={m.id}
                onClick={() => navigate(`/matches/${m.id}`)}
                className="w-full flex items-stretch gap-3 px-3 py-3 border-b border-border last:border-0 hover:bg-surface-2 transition-colors text-left"
              >
                <div className="flex flex-col items-center justify-center w-14 shrink-0 border-r border-border pr-2">
                  <span className="tabular text-2xs text-fg-muted">{shortDate(m.match_date)}</span>
                  <span className={`text-2xs font-semibold ${m.status === 'in_progress' ? 'text-live' : 'text-fg-muted'}`}>
                    {STATE_LABEL[m.status] ?? m.status}
                  </span>
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Bib bib={bibs.a} size="xs" />
                    <span className={`text-sm truncate ${aWon ? 'text-fg font-semibold' : 'text-fg-muted'}`}>{nameA}</span>
                  </span>
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Bib bib={bibs.b} size="xs" />
                    <span className={`text-sm truncate ${bWon ? 'text-fg font-semibold' : 'text-fg-muted'}`}>{nameB}</span>
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center w-8 shrink-0">
                  {score ? (
                    // En juego el marcador va en el color de en vivo, como en la Home.
                    <>
                      <span className={`tabular text-sm font-bold ${isLive ? 'text-live' : aWon ? 'text-fg' : 'text-fg-muted'}`}>{score.a}</span>
                      <span className={`tabular text-sm font-bold ${isLive ? 'text-live' : bWon ? 'text-fg' : 'text-fg-muted'}`}>{score.b}</span>
                    </>
                  ) : (
                    <span className="text-xs text-fg-muted">–</span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
