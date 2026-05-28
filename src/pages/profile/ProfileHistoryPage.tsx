import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import { formatMatchDate, formatTime } from '@/utils/formatters'
import { teamName } from '@/utils/formations'
import { Spinner } from '@/components/ui/Spinner'
import type { MatchWithDetails } from '@/types/app.types'

interface Row {
  id: string
  team: string | null
  matches: MatchWithDetails
}

export function ProfileHistoryPage() {
  const { username } = useParams<{ username?: string }>()
  const { session } = useAuthStore()
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setLoading(true)
      let userId: string | null = null
      if (username) {
        const { data } = await supabase.from('users').select('id').eq('username', username).maybeSingle()
        userId = data?.id ?? null
      } else {
        userId = session?.user.id ?? null
      }
      if (!userId) { setLoading(false); return }

      const { data } = await supabase
        .from('match_participants')
        .select('id, team, attendance_status, matches(*)')
        .eq('user_id', userId)
        .limit(300)

      const all = (data as unknown as Row[]) ?? []
      const finished = all
        .filter(r => r.matches?.status === 'finished')
        .sort((a, b) => (a.matches.match_date < b.matches.match_date ? 1 : -1))
      setRows(finished)
      setLoading(false)
    }
    load()
  }, [username, session?.user.id])

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader title="Historial" />
      <div className="px-4 py-6 space-y-4">
        <p className="text-gray-500 text-sm">{rows.length} partido{rows.length !== 1 ? 's' : ''} jugado{rows.length !== 1 ? 's' : ''}</p>

        {loading ? (
          <div className="flex justify-center py-8">
            <Spinner size={24} />
          </div>
        ) : rows.length === 0 ? (
          <p className="text-gray-500 text-sm">Todavía no hay partidos jugados.</p>
        ) : (
          <div className="space-y-2">
            {rows.map((r) => {
              const m = r.matches
              return (
                <Link
                  key={r.id}
                  to={`/matches/${m.id}`}
                  className="block bg-gray-900 rounded-xl px-4 py-3 hover:bg-gray-800 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <p className="text-white text-sm font-medium truncate">{m.location_name}</p>
                      <p className="text-gray-500 text-xs mt-0.5 capitalize">{formatMatchDate(m.match_date)} · {formatTime(m.start_time)}</p>
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      {m.final_score && <p className="text-white text-sm font-bold">{m.final_score}</p>}
                      {r.team && <p className="text-gray-600 text-xs">{teamName(r.team as 'A' | 'B', m.team_a_name, m.team_b_name)}</p>}
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
