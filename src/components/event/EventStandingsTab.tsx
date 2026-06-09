import type { EventMember } from '@/types/app.types'
import type { EventStandings } from './types'
import { PlayerAvatar } from './PlayerAvatar'
import { RatingBadge } from '@/components/ui/RatingBadge'
import { PointsInfoButton } from '@/components/points/PointsInfoModal'
import { initialLastName } from '@/utils/participants'

interface Props {
  members: EventMember[] // activos, ordenados por puntos
  standings: EventStandings | null
  onPlayer: (u: EventMember['users']) => void
}

export function EventStandingsTab({ members, standings, onPlayer }: Props) {
  if (members.length === 0) {
    return <p className="text-gray-500 text-sm px-4 py-6">Aún no hay jugadores en este evento.</p>
  }

  // Orden: puntos desc y, a igualdad, mejor promedio de rating del evento desc.
  const ratingOf = (uid: string) => {
    const r = standings?.ratingMap[uid]
    return r && r.count > 0 ? r.sum / r.count : -1
  }
  const ordered = [...members].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    return ratingOf(b.user_id) - ratingOf(a.user_id)
  })

  return (
    <div className="px-4 py-4">
      <div className="flex items-center gap-1.5 mb-3">
        <h3 className="text-white font-semibold">Tabla de posiciones</h3>
        <PointsInfoButton />
      </div>
      <div className="bg-gray-900 rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-[1.5rem_1fr_2rem_2.5rem_1.6rem_3rem] gap-x-2 px-3 py-2 border-b border-white/10 items-center">
          <span className="text-gray-500 text-[10px] font-medium">#</span>
          <span className="text-gray-500 text-[10px] font-medium">Jugador</span>
          <span className="text-gray-500 text-[10px] font-medium text-right">PTS</span>
          <span className="text-gray-500 text-[10px] font-medium text-right">%ASI</span>
          <span className="text-gray-500 text-[10px] font-medium text-right">PJ</span>
          <span className="text-gray-500 text-[10px] font-medium text-right">★</span>
        </div>
        {ordered.map((m, idx) => {
          const part = standings?.participationMap[m.user_id] ?? { played: 0, invited: 0 }
          const ri = standings?.ratingMap[m.user_id]
          const res = standings?.resultsMap[m.user_id] ?? { g: 0, e: 0, p: 0 }
          const commitPct = part.invited > 0 ? Math.round((part.played / part.invited) * 100) : null
          const avg = ri && ri.count > 0 ? ri.sum / ri.count : null
          return (
            <button
              key={m.id}
              onClick={() => onPlayer(m.users)}
              className="w-full grid grid-cols-[1.5rem_1fr_2rem_2.5rem_1.6rem_3rem] gap-x-2 px-3 py-2.5 border-b border-white/5 last:border-0 items-center hover:bg-white/5 transition-colors text-left"
            >
              <span className="text-gray-500 text-xs">{idx + 1}</span>
              <div className="flex items-center gap-2 min-w-0">
                <PlayerAvatar user={m.users} size={28} />
                <div className="min-w-0">
                  <p className="text-white text-xs font-medium truncate">
                    {initialLastName(m.users)}
                    {m.role === 'admin' && <span className="text-emerald-400"> ·a</span>}
                  </p>
                  <p className="text-gray-600 text-[10px]">{res.g}G {res.e}E {res.p}P</p>
                </div>
              </div>
              <span className="text-emerald-400 font-bold text-xs text-right">{m.points}</span>
              <span className="text-gray-300 text-xs text-right">{commitPct !== null ? `${commitPct}%` : '—'}</span>
              <span className="text-gray-300 text-xs text-right">{part.played}</span>
              <span className="text-right"><RatingBadge value={avg} size="sm" /></span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
