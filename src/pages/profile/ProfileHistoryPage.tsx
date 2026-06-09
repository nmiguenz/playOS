import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Trash2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import { formatMatchDate, formatTime } from '@/utils/formatters'
import { teamName } from '@/utils/formations'
import { Spinner } from '@/components/ui/Spinner'
import type { MatchWithDetails } from '@/types/app.types'

interface Row {
  id: string
  match_id: string
  team: string | null
  attendance_status: string
  matches: MatchWithDetails
}

export function ProfileHistoryPage() {
  const { username } = useParams<{ username?: string }>()
  const { session } = useAuthStore()
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [pendingRemove, setPendingRemove] = useState<Row | null>(null)
  const [removing, setRemoving] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const isOwnProfile = !username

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
        .select('id, match_id, team, attendance_status, data_removed, matches(*)')
        .eq('user_id', userId)
        .eq('data_removed', false)
        .limit(300)

      const all = (data as unknown as Row[]) ?? []
      const finished = all
        .filter(r => r.matches?.status === 'finished')
        .sort((a, b) => (a.matches.match_date < b.matches.match_date ? 1 : -1))
      setRows(finished)
      setLoading(false)
    }
    load()
  }, [username, session?.user.id, reloadKey])

  async function handleRemove() {
    if (!pendingRemove) return
    setRemoving(true)
    await supabase.from('match_participants').update({ data_removed: true }).eq('id', pendingRemove.id)
    await supabase.rpc('recalc_points_for_match', { p_match_id: pendingRemove.match_id })
    setPendingRemove(null)
    setRemoving(false)
    setReloadKey(k => k + 1)
  }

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
                <div key={r.id} className="flex items-stretch bg-gray-900 rounded-xl overflow-hidden">
                  <Link to={`/matches/${m.id}`} className="flex-1 min-w-0 flex items-center justify-between px-4 py-3 hover:bg-gray-800 transition-colors">
                    <div className="min-w-0 pr-3">
                      <p className="text-white text-sm font-medium truncate">{m.location_name}</p>
                      <p className="text-gray-500 text-xs mt-0.5 capitalize">{formatMatchDate(m.match_date)} · {formatTime(m.start_time)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      {m.final_score && <p className="text-white text-sm font-bold">{m.final_score}</p>}
                      {r.team && <p className="text-gray-600 text-xs">{teamName(r.team as 'A' | 'B', m.team_a_name, m.team_b_name)}</p>}
                    </div>
                  </Link>
                  {isOwnProfile && (
                    <button
                      onClick={() => setPendingRemove(r)}
                      title="Quitar de mi historial"
                      className="shrink-0 w-11 flex items-center justify-center text-gray-600 hover:text-red-400 hover:bg-red-500/10 border-l border-white/5 transition-colors"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {pendingRemove && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-end sm:items-center justify-center p-4" onClick={() => setPendingRemove(null)}>
          <div className="w-full max-w-md bg-gray-900 border border-white/10 rounded-2xl p-5 space-y-3 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-white font-semibold">Quitar de mi historial</h3>
              <button onClick={() => setPendingRemove(null)} className="text-gray-500 hover:text-white transition-colors"><X size={18} /></button>
            </div>
            <p className="text-gray-300 text-sm">
              Vas a quitar este partido de tu historial. Se <b>descontarán tus puntos y tu PJ</b> de este partido.
              Vas a seguir figurando en el partido como <b>«datos eliminados»</b>. Solo afecta tus datos.
            </p>
            <div className="flex gap-3 pt-1">
              <button onClick={handleRemove} disabled={removing} className="flex-1 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg py-2.5 transition-colors">
                {removing ? 'Quitando…' : 'Sí, quitar'}
              </button>
              <button onClick={() => setPendingRemove(null)} disabled={removing} className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-semibold rounded-lg py-2.5 transition-colors">Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
