import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import { formatMatchDate, formatTime } from '@/utils/formatters'
import { teamName } from '@/utils/formations'
import { Spinner } from '@/components/ui/Spinner'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { SectionLabel, EmptyState } from '@/components/ui/Card'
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
    <div className="min-h-screen bg-canvas">
      <PageHeader title="Historial" />
      <div className="px-4 py-6 space-y-4">
        <SectionLabel>
          {rows.length} partido{rows.length !== 1 ? 's' : ''} jugado{rows.length !== 1 ? 's' : ''}
        </SectionLabel>

        {loading ? (
          <div className="flex justify-center py-8">
            <Spinner size={24} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title="Todavía no jugaste ningún partido." />
        ) : (
          <div className="rounded-card border border-border bg-surface overflow-hidden">
            {rows.map((r) => {
              const m = r.matches
              return (
                <div key={r.id} className="flex items-stretch border-b border-border last:border-0">
                  <Link to={`/matches/${m.id}`} className="flex-1 min-w-0 flex items-center justify-between px-4 py-3 hover:bg-surface-2 transition-colors">
                    <div className="min-w-0 pr-3">
                      <p className="tabular text-2xs uppercase text-fg-muted">
                        {formatMatchDate(m.match_date)} · {formatTime(m.start_time)}
                      </p>
                      <p className="text-sm font-medium text-fg truncate mt-0.5">{m.location_name}</p>
                    </div>
                    <div className="text-right shrink-0">
                      {m.final_score && <p className="tabular text-sm font-bold text-fg">{m.final_score}</p>}
                      {r.team && <p className="text-2xs text-fg-muted">{teamName(r.team as 'A' | 'B', m.team_a_name, m.team_b_name)}</p>}
                    </div>
                  </Link>
                  {isOwnProfile && (
                    <button
                      onClick={() => setPendingRemove(r)}
                      title="Quitar de mi historial"
                      className="shrink-0 w-11 flex items-center justify-center text-fg-muted hover:text-live hover:bg-live/10 border-l border-border transition-colors"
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

      <Sheet
        open={pendingRemove != null}
        onClose={() => setPendingRemove(null)}
        title="Quitar de mi historial"
      >
        <p className="text-sm text-fg leading-relaxed">
          Se te <b>descuentan los puntos y el partido jugado</b>. Vas a seguir figurando en el partido
          como <b>«datos eliminados»</b>: solo se borran tus datos, no el partido.
        </p>
        <div className="flex gap-2">
          <Button variant="dangerSolid" className="flex-1" disabled={removing} onClick={handleRemove}>
            {removing ? 'Quitando…' : 'Sí, quitar'}
          </Button>
          <Button variant="secondary" className="flex-1" disabled={removing} onClick={() => setPendingRemove(null)}>
            Volver
          </Button>
        </div>
      </Sheet>
    </div>
  )
}
