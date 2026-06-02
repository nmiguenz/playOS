import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, CalendarPlus, ChevronRight, Bell, Star } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { formatMatchDate, formatTime } from '@/utils/formatters'
import { Spinner } from '@/components/ui/Spinner'
import { PWAInstallModal } from '@/components/pwa/PWAInstallModal'
import type { Database } from '@/types/database.types'

type Match = Database['public']['Tables']['matches']['Row']
type Participant = Database['public']['Tables']['match_participants']['Row'] & { matches: Match }
type Event = Database['public']['Tables']['events']['Row']
type EventInvite = Database['public']['Tables']['event_members']['Row'] & { events: Event }

const STATUS_LABEL: Record<string, string> = {
  created: 'Abierto',
  full: 'Completo',
  in_progress: 'En juego',
  finished: 'Finalizado',
  cancelled: 'Cancelado',
}

const STATUS_DOT: Record<string, string> = {
  created: 'bg-emerald-400',
  full: 'bg-yellow-400',
  in_progress: 'bg-blue-400 animate-pulse',
  finished: 'bg-gray-500',
  cancelled: 'bg-red-400',
}

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

export function HomePage() {
  const { session, userProfile } = useAuthStore()
  const navigate = useNavigate()
  const [upcoming, setUpcoming] = useState<Participant[]>([])
  const [liveMatches, setLiveMatches] = useState<Participant[]>([])
  const [favoriteEvent, setFavoriteEvent] = useState<Event | null>(null)
  const [favoriteNextMatch, setFavoriteNextMatch] = useState<Match | null>(null)
  const [eventInvites, setEventInvites] = useState<EventInvite[]>([])
  const [expiredMatches, setExpiredMatches] = useState<Match[]>([])
  const [loading, setLoading] = useState(true)
  const [acceptingEvent, setAcceptingEvent] = useState<string | null>(null)
  // Track which expired matches have been dismissed this session
  const [dismissedExpired, setDismissedExpired] = useState<Set<string>>(new Set())
  const [resolvingExpired, setResolvingExpired] = useState<string | null>(null)
  // Modal de instalación PWA — se muestra solo al primer Home post-login,
  // si el usuario no eligió "No volver a mostrar" y la app no corre en standalone.
  const [showPwaModal, setShowPwaModal] = useState(false)

  useEffect(() => {
    if (localStorage.getItem('pwaInstallDismissed') === '1') return
    if (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) return
    if (sessionStorage.getItem('justLoggedIn') === '1') {
      sessionStorage.removeItem('justLoggedIn')
      setShowPwaModal(true)
    }
  }, [])

  useEffect(() => {
    if (!session) return

    const today = new Date().toISOString().slice(0, 10)

    Promise.all([
      supabase
        .from('match_participants')
        .select('*, matches(*)')
        .eq('user_id', session.user.id)
        .in('attendance_status', ['invited', 'confirmed'])
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('event_members')
        .select('*, events(*)')
        .eq('user_id', session.user.id)
        .eq('status', 'invited'),
      supabase
        .from('matches')
        .select('*')
        .eq('created_by', session.user.id)
        .in('status', ['created', 'full'])
        .lt('match_date', today)
        .order('match_date', { ascending: false })
        .limit(10),
    ]).then(([{ data: matchData }, { data: evData }, { data: expiredData }]) => {
      const rows = (matchData ?? []) as unknown as Participant[]
      setUpcoming(rows.filter((r) =>
        r.matches.match_date >= today
        && r.matches.status !== 'finished'
        && r.matches.status !== 'cancelled'
        && r.matches.status !== 'in_progress'
      ))
      setLiveMatches(rows.filter((r) => r.matches.status === 'in_progress'))
      setEventInvites((evData as unknown as EventInvite[]) ?? [])
      setExpiredMatches((expiredData as Match[]) ?? [])
      setLoading(false)
    })
  }, [session])

  // Favorite event (highlighted on home for quick access)
  useEffect(() => {
    const favId = userProfile?.favorite_event_id
    if (!favId) { setFavoriteEvent(null); setFavoriteNextMatch(null); return }
    const today = new Date().toISOString().slice(0, 10)
    Promise.all([
      supabase.from('events').select('*').eq('id', favId).maybeSingle(),
      supabase.from('matches').select('*')
        .eq('event_id', favId)
        .in('status', ['created', 'full', 'in_progress'])
        .gte('match_date', today)
        .order('match_date', { ascending: true })
        .limit(1),
    ]).then(([{ data: ev }, { data: nm }]) => {
      setFavoriteEvent(ev as Event | null)
      setFavoriteNextMatch((nm?.[0] as Match) ?? null)
    })
  }, [userProfile?.favorite_event_id])

  async function handleAcceptEventInvite(memberId: string) {
    setAcceptingEvent(memberId)
    await supabase.from('event_members').update({ status: 'active' }).eq('id', memberId)
    setEventInvites(prev => prev.filter(e => e.id !== memberId))
    setAcceptingEvent(null)
  }

  async function handleExpiredPlayed(match: Match) {
    setResolvingExpired(match.id)
    // Set to in_progress so FinalizeMatchPage can finalize it
    await supabase.from('matches').update({
      status: 'in_progress',
      started_at: `${match.match_date}T${match.start_time}`,
    }).eq('id', match.id)
    navigate(`/matches/${match.id}/finalize`)
  }

  async function handleExpiredCancelled(matchId: string) {
    setResolvingExpired(matchId)
    await supabase.from('matches').update({ status: 'cancelled' }).eq('id', matchId)
    setExpiredMatches(prev => prev.filter(m => m.id !== matchId))
    setResolvingExpired(null)
  }

  function dismissExpired(matchId: string) {
    setDismissedExpired(prev => new Set([...prev, matchId]))
  }

  const pendingCount = upcoming.filter((r) => r.attendance_status === 'invited').length
  const firstName = userProfile?.display_name || userProfile?.first_name || ''
  const visibleExpired = expiredMatches.filter(m => !dismissedExpired.has(m.id))

  return (
    <div className="min-h-screen bg-gray-950">

      {/* Header */}
      <div className="px-5 pt-10 pb-6">
        <p className="text-gray-500 text-sm font-medium mb-0.5">Bienvenido</p>
        <h1 className="text-white text-2xl font-bold tracking-tight">
          {firstName || '...'}
        </h1>
      </div>

      <div className="px-4 space-y-5 pb-6">

        {/* Expired match prompts */}
        {visibleExpired.length > 0 && (
          <div className="space-y-3">
            {visibleExpired.map((m) => (
              <div key={m.id} className="bg-orange-500/10 border border-orange-500/25 rounded-2xl p-4 space-y-3">
                <div>
                  <p className="text-orange-300 text-sm font-semibold">Partido sin cerrar</p>
                  <p className="text-gray-400 text-xs mt-0.5 capitalize">
                    {formatMatchDate(m.match_date)} · {formatTime(m.start_time)} · {m.location_name ?? m.location_address}
                  </p>
                </div>
                <p className="text-gray-300 text-sm">¿Se jugó este partido?</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleExpiredPlayed(m)}
                    disabled={resolvingExpired === m.id}
                    className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-sm font-semibold rounded-xl py-2.5 transition-colors"
                  >
                    {resolvingExpired === m.id ? '...' : 'Sí, completar'}
                  </button>
                  <button
                    onClick={() => handleExpiredCancelled(m.id)}
                    disabled={resolvingExpired === m.id}
                    className="flex-1 bg-red-500/20 hover:bg-red-500/30 disabled:opacity-50 text-red-400 text-sm font-semibold rounded-xl py-2.5 transition-colors"
                  >
                    No, cancelar
                  </button>
                  <button
                    onClick={() => dismissExpired(m.id)}
                    className="px-3 text-gray-500 hover:text-gray-300 text-sm transition-colors"
                    title="Ignorar"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pending match confirmation banner */}
        {pendingCount > 0 && (
          <div className="flex items-center gap-3 bg-yellow-500/10 border border-yellow-500/20 rounded-2xl px-4 py-3">
            <Bell size={16} className="text-yellow-400 shrink-0" />
            <p className="text-yellow-300 text-sm font-medium">
              {pendingCount === 1
                ? '1 partido esperando tu confirmación'
                : `${pendingCount} partidos esperando confirmación`}
            </p>
          </div>
        )}

        {/* Event invites */}
        {eventInvites.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-white font-semibold text-base">Invitaciones a eventos</h2>
            {eventInvites.map((inv) => (
              <div
                key={inv.id}
                className="bg-white/4 border border-white/6 rounded-2xl px-4 py-3 flex items-center justify-between"
              >
                <div>
                  <p className="text-white font-medium text-sm">{inv.events.event_name}</p>
                  <p className="text-gray-500 text-xs mt-0.5">Te invitaron a unirte</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => navigate(`/events/${inv.event_id}`)}
                    className="text-xs text-gray-400 hover:text-white px-2 py-1 rounded-lg transition-colors"
                  >
                    Ver
                  </button>
                  <button
                    onClick={() => handleAcceptEventInvite(inv.id)}
                    disabled={acceptingEvent === inv.id}
                    className="text-xs font-medium px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 disabled:opacity-50 transition-colors"
                  >
                    {acceptingEvent === inv.id ? '...' : 'Aceptar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Favorite event — quick access */}
        {favoriteEvent && (
          <button
            onClick={() => navigate(`/events/${favoriteEvent.id}`)}
            className="w-full text-left bg-gradient-to-br from-yellow-500/10 to-amber-600/5 hover:from-yellow-500/15 active:scale-[0.99] border border-yellow-500/25 rounded-2xl px-4 py-4 flex items-center justify-between transition-all"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <Star size={13} className="text-yellow-400 fill-yellow-400" />
                <span className="text-yellow-300 text-[11px] font-semibold uppercase tracking-wide">Tu evento</span>
              </div>
              <p className="text-white font-semibold truncate">{favoriteEvent.event_name}</p>
              <p className="text-gray-400 text-xs mt-0.5 truncate">
                {favoriteEvent.day_of_week != null && DAYS[favoriteEvent.day_of_week]}
                {favoriteEvent.start_time && ` · ${formatTime(favoriteEvent.start_time)}`}
                {favoriteNextMatch && ` · Próximo ${formatMatchDate(favoriteNextMatch.match_date)}`}
              </p>
            </div>
            <ChevronRight size={16} className="text-yellow-400/70 shrink-0 ml-3" />
          </button>
        )}

        {/* Live matches */}
        {liveMatches.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-white font-semibold text-base">En vivo</h2>
            {liveMatches.map((r) => (
              <button
                key={r.id}
                onClick={() => navigate(`/matches/${r.matches.id}/live`)}
                className="w-full bg-blue-500/10 hover:bg-blue-500/15 active:scale-[0.99] border border-blue-500/30 rounded-2xl px-4 py-4 flex items-center justify-between text-left transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-pulse shrink-0" />
                  <div className="min-w-0">
                    <p className="text-white font-medium text-sm truncate">
                      {r.matches.location_name ?? r.matches.location_address}
                    </p>
                    <p className="text-blue-300 text-xs font-semibold mt-0.5">EN VIVO ahora</p>
                  </div>
                </div>
                <ChevronRight size={14} className="text-blue-400 shrink-0 ml-3" />
              </button>
            ))}
          </div>
        )}

        {/* Quick actions */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => navigate('/matches/new')}
            className="flex flex-col items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-white font-semibold rounded-2xl py-5 transition-all shadow-lg shadow-emerald-500/20"
          >
            <Plus size={22} strokeWidth={2.5} />
            <span className="text-sm">Nuevo partido</span>
          </button>
          <button
            onClick={() => navigate('/events/new')}
            className="flex flex-col items-center justify-center gap-2 bg-white/5 hover:bg-white/8 active:scale-95 border border-white/8 text-white font-semibold rounded-2xl py-5 transition-all"
          >
            <CalendarPlus size={22} strokeWidth={1.8} />
            <span className="text-sm">Nuevo evento</span>
          </button>
        </div>

        {/* Upcoming matches */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-white font-semibold text-base">Próximos partidos</h2>
            {upcoming.length > 0 && (
              <span className="text-gray-500 text-xs">{upcoming.length} partido{upcoming.length !== 1 ? 's' : ''}</span>
            )}
          </div>

          {loading ? (
            <div className="flex justify-center py-8">
              <Spinner size={24} />
            </div>
          ) : upcoming.length === 0 ? (
            <div className="bg-white/3 border border-white/5 rounded-2xl px-4 py-8 text-center">
              <p className="text-gray-500 text-sm">No tenés partidos próximos.</p>
              <button
                onClick={() => navigate('/matches/new')}
                className="mt-3 text-emerald-400 text-sm font-medium hover:text-emerald-300 transition-colors"
              >
                Crear un partido →
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {upcoming.map((r) => (
                <button
                  key={r.id}
                  onClick={() => navigate(`/matches/${r.matches.id}`)}
                  className="w-full bg-white/4 hover:bg-white/6 active:scale-[0.99] border border-white/6 rounded-2xl px-4 py-4 flex items-center justify-between text-left transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[r.matches.status] ?? 'bg-gray-500'}`} />
                    <div className="min-w-0">
                      <p className="text-white font-medium text-sm capitalize truncate">
                        {formatMatchDate(r.matches.match_date)}
                      </p>
                      <p className="text-gray-500 text-xs mt-0.5 truncate">
                        {formatTime(r.matches.start_time)} · {r.matches.location_name}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <div className="text-right">
                      <span className="text-gray-400 text-xs">
                        {STATUS_LABEL[r.matches.status]}
                      </span>
                      {r.attendance_status === 'invited' && (
                        <p className="text-yellow-400 text-xs font-medium">Confirmar</p>
                      )}
                    </div>
                    <ChevronRight size={14} className="text-gray-600" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {showPwaModal && (
        <PWAInstallModal
          onClose={() => setShowPwaModal(false)}
          onDismiss={() => { localStorage.setItem('pwaInstallDismissed', '1'); setShowPwaModal(false) }}
        />
      )}
    </div>
  )
}
