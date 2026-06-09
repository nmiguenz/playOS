import { useNavigate } from 'react-router-dom'
import type { Database } from '@/types/database.types'
import { teamName } from '@/utils/formations'

type Match = Database['public']['Tables']['matches']['Row']

interface Props {
  matches: Match[]
  isAdmin: boolean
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

function parseScore(m: Match): { a: number; b: number } | null {
  if (m.final_score) {
    const [a, b] = m.final_score.split('-').map(s => parseInt(s.trim(), 10))
    if (!isNaN(a) && !isNaN(b)) return { a, b }
  }
  return null
}

export function EventMatchesTab({ matches, isAdmin, onCreateMatch }: Props) {
  const navigate = useNavigate()

  return (
    <div className="px-4 py-4 space-y-3">
      {isAdmin && (
        <button
          onClick={onCreateMatch}
          className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl py-3 transition-colors"
        >
          + Crear partido
        </button>
      )}

      {matches.length === 0 ? (
        <p className="text-gray-500 text-sm">Aún no hay partidos para este evento.</p>
      ) : (
        <div className="bg-gray-900 rounded-2xl overflow-hidden">
          {matches.map(m => {
            const score = parseScore(m)
            const nameA = teamName('A', m.team_a_name, m.team_b_name)
            const nameB = teamName('B', m.team_a_name, m.team_b_name)
            const aWon = m.winning_team === 'A'
            const bWon = m.winning_team === 'B'
            return (
              <button
                key={m.id}
                onClick={() => navigate(`/matches/${m.id}`)}
                className="w-full flex items-stretch gap-3 px-3 py-3 border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors text-left"
              >
                <div className="flex flex-col items-center justify-center w-14 shrink-0 border-r border-white/10 pr-2">
                  <span className="text-gray-400 text-[11px]">{shortDate(m.match_date)}</span>
                  <span className={`text-[10px] font-semibold ${m.status === 'in_progress' ? 'text-blue-400' : 'text-gray-500'}`}>
                    {STATE_LABEL[m.status] ?? m.status}
                  </span>
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">
                  <span className={`text-sm truncate ${aWon ? 'text-white font-semibold' : 'text-gray-400'}`}>{nameA}</span>
                  <span className={`text-sm truncate ${bWon ? 'text-white font-semibold' : 'text-gray-400'}`}>{nameB}</span>
                </div>
                <div className="flex flex-col items-center justify-center w-8 shrink-0">
                  {score ? (
                    <>
                      <span className={`text-sm font-bold ${aWon ? 'text-white' : 'text-gray-400'}`}>{score.a}</span>
                      <span className={`text-sm font-bold ${bWon ? 'text-white' : 'text-gray-400'}`}>{score.b}</span>
                    </>
                  ) : (
                    <span className="text-gray-600 text-xs">–</span>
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
