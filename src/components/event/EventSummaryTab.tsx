import { useNavigate } from 'react-router-dom'
import { Trophy } from 'lucide-react'
import type { Database } from '@/types/database.types'
import type { EventMember } from '@/types/app.types'
import type { EventStandings, EventSummary } from './types'
import { PlayerAvatar } from './PlayerAvatar'
import { RatingBadge } from '@/components/ui/RatingBadge'
import { initialLastName } from '@/utils/participants'
import { formatPosition, formatMatchDate, formatTime } from '@/utils/formatters'

type Match = Database['public']['Tables']['matches']['Row']

const MIN_VOTES_FIGURA = 3

interface Props {
  members: EventMember[]
  standings: EventStandings | null
  summary: EventSummary | null
  upcomingMatch: Match | undefined
  onPlayer: (u: EventMember['users']) => void
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-white/5 last:border-0">
      <span className="text-gray-400 text-sm">{label}</span>
      <span className="text-white text-sm font-semibold">{value}</span>
    </div>
  )
}

export function EventSummaryTab({ members, standings, summary, upcomingMatch, onPlayer }: Props) {
  const navigate = useNavigate()
  const byId = (uid: string) => members.find(m => m.user_id === uid)

  // Figura del evento: mejor promedio con mínimo de votos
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

  // Goleador del evento
  const topScorer = summary?.topScorers[0]
  const goleadorMember = topScorer ? byId(topScorer.user_id) : undefined

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Próximo partido */}
      {upcomingMatch && (
        <button
          onClick={() => navigate(`/matches/${upcomingMatch.id}`)}
          className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 flex items-center justify-between text-left"
        >
          <div className="min-w-0">
            <p className="text-emerald-300 text-[10px] uppercase tracking-wide font-semibold">
              {upcomingMatch.status === 'in_progress' ? 'En juego' : 'Próximo partido'}
            </p>
            <p className="text-white font-medium capitalize truncate">{formatMatchDate(upcomingMatch.match_date)}</p>
            <p className="text-gray-400 text-xs truncate">{formatTime(upcomingMatch.start_time)} · {upcomingMatch.location_name}</p>
          </div>
          <span className="text-emerald-400 text-sm shrink-0 ml-2">Ver →</span>
        </button>
      )}

      {/* Destacados: Figura + Goleador */}
      <div className="grid grid-cols-1 gap-3">
        {figura && (
          <button
            onClick={() => onPlayer(figura!.member.users)}
            className="w-full bg-gradient-to-br from-violet-500/15 to-purple-700/5 border border-violet-500/30 rounded-2xl p-4 flex items-center gap-3 text-left"
          >
            <div className="flex items-center gap-1.5 text-violet-300 text-[10px] uppercase tracking-wide font-semibold shrink-0">
              <Trophy size={14} /> Figura
            </div>
            <PlayerAvatar user={figura.member.users} size={48} />
            <div className="min-w-0 flex-1">
              <p className="text-white font-bold truncate">{initialLastName(figura.member.users)}</p>
              <p className="text-gray-400 text-xs">{formatPosition(figura.member.users.general_position)}</p>
            </div>
            <RatingBadge value={figura.avg} size="lg" />
          </button>
        )}
        {goleadorMember && topScorer && (
          <button
            onClick={() => onPlayer(goleadorMember.users)}
            className="w-full bg-gradient-to-br from-orange-500/15 to-amber-600/5 border border-orange-500/30 rounded-2xl p-4 flex items-center gap-3 text-left"
          >
            <div className="flex items-center gap-1.5 text-orange-300 text-[10px] uppercase tracking-wide font-semibold shrink-0">
              ⚽ Goleador
            </div>
            <PlayerAvatar user={goleadorMember.users} size={48} />
            <div className="min-w-0 flex-1">
              <p className="text-white font-bold truncate">{initialLastName(goleadorMember.users)}</p>
              <p className="text-gray-400 text-xs">{formatPosition(goleadorMember.users.general_position)}</p>
            </div>
            <span className="text-orange-300 font-bold text-lg shrink-0">{topScorer.goals} <span className="text-xs font-medium">goles</span></span>
          </button>
        )}
      </div>

      {/* Resumen de estadísticas */}
      <div className="bg-gray-900 rounded-2xl p-4">
        <h3 className="text-white font-semibold mb-1">Resumen de estadísticas</h3>
        {summary && summary.finishedCount > 0 ? (
          <div>
            <StatRow label="Partidos jugados" value={`${summary.finishedCount}`} />
            <StatRow label="Promedio de goles" value={summary.avgGoals != null ? summary.avgGoals.toFixed(2) : '—'} />
            <StatRow label="Total de goles" value={`${summary.goalsTotal}`} />
            <StatRow label="Victorias Local" value={pct(summary.winA, summary.finishedCount)} />
            <StatRow label="Empates" value={pct(summary.winDraw, summary.finishedCount)} />
            <StatRow label="Victorias Visitante" value={pct(summary.winB, summary.finishedCount)} />
          </div>
        ) : (
          <p className="text-gray-500 text-sm mt-1">Todavía no hay partidos finalizados.</p>
        )}
      </div>
    </div>
  )
}

function pct(n: number, total: number): string {
  if (total <= 0) return '—'
  return `${Math.round((n / total) * 100)}%`
}
