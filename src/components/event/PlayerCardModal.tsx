import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { EventMember } from '@/types/app.types'
import type { EventStandings, EventSummary } from './types'
import { PlayerAvatar } from './PlayerAvatar'
import { RatingGauge } from '@/components/ui/RatingGauge'
import { StatRing } from '@/components/ui/StatRing'
import { KpiCard } from '@/components/ui/KpiCard'
import { RatingTimeline, type RatingPoint } from '@/components/ui/RatingTimeline'
import { formatPosition } from '@/utils/formatters'
import { ageFromDob } from '@/utils/participants'

interface Props {
  user: EventMember['users']
  eventId: string
  standings: EventStandings | null
  summary: EventSummary | null
  pointsInEvent: number
  onClose: () => void
}

export function PlayerCardModal({ user, eventId, standings, summary, pointsInEvent, onClose }: Props) {
  const navigate = useNavigate()
  const [series, setSeries] = useState<RatingPoint[] | null>(null)

  useEffect(() => {
    let cancelled = false
    supabase
      .from('player_ratings')
      .select('rating, matches!inner(match_date, event_id, status)')
      .eq('rated_user_id', user.id)
      .then(({ data }) => {
        if (cancelled) return
        type Row = { rating: number; matches: { match_date: string; event_id: string | null; status: string } | null }
        const rows = (data ?? []) as unknown as Row[]
        const byDate: Record<string, { sum: number; count: number }> = {}
        for (const r of rows) {
          const mm = r.matches
          if (!mm || mm.event_id !== eventId || mm.status !== 'finished') continue
          if (!byDate[mm.match_date]) byDate[mm.match_date] = { sum: 0, count: 0 }
          byDate[mm.match_date].sum += r.rating
          byDate[mm.match_date].count++
        }
        const points = Object.keys(byDate).sort().map(d => ({ date: d, rating: byDate[d].sum / byDate[d].count }))
        setSeries(points)
      })
    return () => { cancelled = true }
  }, [user.id, eventId])

  const part = standings?.participationMap[user.id] ?? { played: 0, invited: 0 }
  const ri = standings?.ratingMap[user.id]
  const res = standings?.resultsMap[user.id] ?? { g: 0, e: 0, p: 0 }
  const avg = ri && ri.count > 0 ? ri.sum / ri.count : null
  const commitPct = part.invited > 0 ? (part.played / part.invited) * 100 : null
  const goals = summary?.topScorers.find(s => s.user_id === user.id)?.goals ?? 0
  const age = ageFromDob(user.date_of_birth)
  const nickname = user.display_name && user.display_name !== `${user.first_name} ${user.last_name}`.trim()
    ? user.display_name : null

  return (
    <div className="fixed inset-0 z-[70] bg-black/75 flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-md bg-gray-900 border border-white/10 rounded-2xl p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar user={user} size={56} />
            <div className="min-w-0">
              <p className="text-white font-bold truncate">
                {user.first_name} {user.last_name}
                {nickname && <span className="text-gray-400 font-normal"> «{nickname}»</span>}
              </p>
              <p className="text-gray-500 text-xs">@{user.username}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors shrink-0">
            <X size={18} />
          </button>
        </div>

        {/* Chips identidad */}
        <div className="flex flex-wrap gap-1.5 text-xs">
          <span className="bg-white/5 text-gray-300 px-2 py-1 rounded">{formatPosition(user.general_position)}</span>
          {age != null && <span className="bg-white/5 text-gray-300 px-2 py-1 rounded">{age} años</span>}
          {user.city && <span className="bg-white/5 text-gray-300 px-2 py-1 rounded">{user.city}</span>}
        </div>

        {/* Gauges */}
        <div className="bg-white/4 border border-white/8 rounded-xl p-3 flex items-center justify-around">
          <RatingGauge value={avg} label="Rating" />
          <StatRing pct={commitPct} label="Compromiso" />
        </div>

        {/* Evolución de rating por fechas */}
        <div className="bg-white/4 border border-white/8 rounded-xl p-3">
          <p className="text-gray-500 text-[10px] uppercase tracking-wide font-semibold mb-2">Evolución de rating</p>
          {series == null ? <p className="text-gray-600 text-xs">Cargando…</p> : <RatingTimeline points={series} />}
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-2">
          <KpiCard value={part.played} label="PJ" />
          <KpiCard value={goals} label="Goles" accent="text-orange-400" />
          <KpiCard value={`${res.g}/${res.e}/${res.p}`} label="G/E/P" />
          <KpiCard value={pointsInEvent} label="Pts evento" accent="text-emerald-400" />
          <KpiCard value={user.global_points ?? 0} label="Pts global" accent="text-emerald-400" />
          <KpiCard value={avg != null ? avg.toFixed(1) : '—'} label="Rating" accent="text-violet-400" />
        </div>

        <button
          onClick={() => { onClose(); navigate(`/profile/${user.username}`) }}
          className="w-full bg-emerald-500 hover:bg-emerald-400 text-white font-semibold rounded-xl py-3 transition-colors"
        >
          Ver perfil completo
        </button>
      </div>
    </div>
  )
}
