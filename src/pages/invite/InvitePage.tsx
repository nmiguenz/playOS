import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { Calendar, Clock, MapPin, Users } from 'lucide-react'
import { formatMatchDate, formatTime } from '@/utils/formatters'
import { findConfirmedOverlap, overlapMessage } from '@/utils/overlap'
import { Spinner } from '@/components/ui/Spinner'
import type { MatchWithDetails } from '@/types/app.types'

export function InvitePage() {
  const { token } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const { session } = useAuthStore()

  const [match, setMatch] = useState<MatchWithDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [joined, setJoined] = useState(false)

  useEffect(() => {
    if (!token || !session) {
      setLoading(false)
      return
    }

    supabase
      .from('matches')
      .select('*')
      .eq('invite_token', token)
      .single()
      .then(async ({ data, error: err }) => {
        if (err || !data) {
          setError('Invitación no válida o expirada.')
          setLoading(false)
          return
        }

        const matchData = data as MatchWithDetails

        if (matchData.event_id) {
          const { data: membership } = await supabase
            .from('event_members')
            .select('status')
            .eq('event_id', matchData.event_id)
            .eq('user_id', session.user.id)
            .maybeSingle()

          if (!membership || membership.status !== 'active') {
            setError('Este partido es privado. Pedile al organizador que te agregue al evento.')
            setLoading(false)
            return
          }
        }

        setMatch(matchData)
        setLoading(false)
      })
  }, [token, session])

  async function handleJoin() {
    if (!session || !match) return
    setJoining(true)
    setError(null)

    // Bloquear si el partido se solapa con otro donde ya está confirmado
    const conflict = await findConfirmedOverlap(session.user.id, match)
    if (conflict) {
      setError(overlapMessage(conflict))
      setJoining(false)
      return
    }

    const { error: err } = await supabase.from('match_participants').upsert(
      {
        match_id: match.id,
        user_id: session.user.id,
        role_in_match: 'player',
        attendance_status: 'confirmed',
      },
      { onConflict: 'match_id,user_id' },
    )

    if (err) {
      setError('No se pudo unirse al partido. Intentá de nuevo.')
    } else {
      setJoined(true)
    }
    setJoining(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
        <div className="text-center space-y-4">
          <p className="text-fg text-lg font-semibold">Te invitaron a un partido</p>
          <p className="text-fg-muted text-sm">Iniciá sesión para unirte</p>
          <button
            onClick={() => navigate(`/login?redirect=${encodeURIComponent(`/invite/${token}`)}`)}
            className="bg-accent hover:bg-accent-hover text-on-accent font-semibold rounded-lg px-6 py-3 transition-colors"
          >
            Iniciar sesión
          </button>
        </div>
      </div>
    )
  }

  if (error && !match) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
        <p className="text-live text-center">{error}</p>
      </div>
    )
  }

  if (!match) return null

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <p className="text-fg-muted text-sm mb-1">Te invitaron a un partido</p>
          <h1 className="text-fg text-2xl font-bold">⚽ PlayOS</h1>
        </div>

        <div className="rounded-card border border-border bg-surface p-4 space-y-2.5">
          <div className="flex items-center gap-2.5 text-sm text-fg">
            <Calendar size={15} className="text-fg-muted shrink-0" />
            <span className="capitalize">{formatMatchDate(match.match_date)}</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-fg">
            <Clock size={15} className="text-fg-muted shrink-0" />
            <span className="tabular">{formatTime(match.start_time)}</span>
            <span className="text-fg-muted">· {match.estimated_duration_minutes} min</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-fg">
            <MapPin size={15} className="text-fg-muted shrink-0" />
            <span className="truncate">{match.location_name}</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-fg">
            <Users size={15} className="text-fg-muted shrink-0" />
            <span><span className="tabular">{match.total_slots}</span> lugares</span>
          </div>
        </div>

        {joined ? (
          <div className="space-y-3">
            <p className="text-accent text-center font-medium">¡Te uniste al partido!</p>
            <button
              onClick={() => navigate(`/matches/${match.id}`)}
              className="w-full bg-accent hover:bg-accent-hover text-on-accent font-semibold rounded-lg py-3 transition-colors"
            >
              Ver partido
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {error && <p className="text-live text-sm text-center">{error}</p>}
            <button
              onClick={handleJoin}
              disabled={joining || match.status === 'cancelled' || match.status === 'finished'}
              className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-on-accent font-semibold rounded-lg py-3 transition-colors"
            >
              {joining ? 'Uniéndose...' : 'Unirme al partido'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
