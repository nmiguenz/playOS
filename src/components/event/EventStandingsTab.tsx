import type { EventMember } from '@/types/app.types'
import type { EventStandings } from './types'
import { PlayerAvatar } from './PlayerAvatar'
import { RatingBadge } from '@/components/ui/RatingBadge'
import { SectionLabel, EmptyState } from '@/components/ui/Card'
import { PointsInfoButton } from '@/components/points/PointsInfoModal'
import { initialLastName } from '@/utils/participants'

interface Props {
  members: EventMember[] // activos, ordenados por puntos
  standings: EventStandings | null
  onPlayer: (u: EventMember['users']) => void
}

export function EventStandingsTab({ members, standings, onPlayer }: Props) {
  if (members.length === 0) {
    return (
      <div className="px-4 py-5">
        <EmptyState title="Todavía no hay jugadores en este evento." />
      </div>
    )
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

  const COLS = 'grid-cols-[1.25rem_1fr_2.2rem_2.6rem_1.8rem_2.8rem]'

  return (
    <div className="px-4 py-4">
      <div className="flex items-center gap-1.5 mb-2">
        <SectionLabel>Tabla de posiciones</SectionLabel>
        <PointsInfoButton />
      </div>
      <div className="rounded-card border border-border bg-surface overflow-hidden">
        <div className={`grid ${COLS} gap-x-2 px-3 py-1.5 border-b border-border items-center`}>
          {['#', 'Jugador', 'PTS', '%ASI', 'PJ', 'VAL'].map((h, i) => (
            <span key={h} className={`text-2xs font-semibold text-fg-muted ${i > 1 ? 'text-right' : ''}`}>
              {h}
            </span>
          ))}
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
              className={`w-full grid ${COLS} gap-x-2 px-3 py-2.5 border-b border-border last:border-0 items-center hover:bg-surface-2 transition-colors text-left`}
            >
              <span className="tabular text-xs text-fg-muted">{idx + 1}</span>
              <div className="flex items-center gap-2 min-w-0">
                <PlayerAvatar user={m.users} size={28} />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-fg truncate">
                    {initialLastName(m.users)}
                    {m.role === 'admin' && <span className="text-2xs text-accent"> · admin</span>}
                  </p>
                  <p className="tabular text-2xs text-fg-muted">{res.g}G {res.e}E {res.p}P</p>
                </div>
              </div>
              <span className="tabular text-xs font-bold text-accent text-right">{m.points}</span>
              <span className="tabular text-xs text-fg text-right">{commitPct !== null ? `${commitPct}%` : '—'}</span>
              <span className="tabular text-xs text-fg text-right">{part.played}</span>
              <span className="text-right"><RatingBadge value={avg} size="sm" /></span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
