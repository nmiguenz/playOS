import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/layout/PageHeader'
import { formatMatchDate, formatTime } from '@/utils/formatters'
import type { Database } from '@/types/database.types'

type Match = Database['public']['Tables']['matches']['Row']

export function EventHistoryPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [matches, setMatches] = useState<Match[]>([])
  const [eventName, setEventName] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    Promise.all([
      supabase.from('events').select('event_name').eq('id', id).maybeSingle(),
      supabase.from('matches').select('*').eq('event_id', id).eq('status', 'finished').order('match_date', { ascending: false }),
    ]).then(([{ data: ev }, { data: ms }]) => {
      setEventName(ev?.event_name ?? '')
      setMatches((ms as Match[]) ?? [])
      setLoading(false)
    })
  }, [id])

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader title="Historial" />
      <div className="px-4 py-6 space-y-4">
        {eventName && <p className="text-gray-500 text-sm">{eventName} · {matches.length} partido{matches.length !== 1 ? 's' : ''} jugado{matches.length !== 1 ? 's' : ''}</p>}

        {loading ? (
          <div className="flex justify-center py-8">
            <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : matches.length === 0 ? (
          <p className="text-gray-500 text-sm">Todavía no hay partidos jugados en este evento.</p>
        ) : (
          <div className="space-y-2">
            {matches.map((m) => (
              <button
                key={m.id}
                onClick={() => navigate(`/matches/${m.id}`)}
                className="w-full bg-gray-900 rounded-xl px-4 py-3 flex items-center justify-between text-left"
              >
                <div className="min-w-0">
                  <p className="text-white font-medium capitalize truncate">{formatMatchDate(m.match_date)}</p>
                  <p className="text-gray-500 text-sm truncate">{formatTime(m.start_time)} · {m.location_name}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-3">
                  {m.final_score && <span className="text-white text-sm font-semibold">{m.final_score}</span>}
                  <ChevronRight size={14} className="text-gray-600" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
