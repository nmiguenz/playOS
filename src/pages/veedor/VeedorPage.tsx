import { useEffect, useRef, useState, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { LivePitch } from '@/components/match/LivePitch'
import type { MatchParticipantWithUser } from '@/types/app.types'

interface LiveParticipant {
  id: string
  user_id: string | null
  guest_name: string | null
  team: 'A' | 'B' | null
  slot_index: number | null
  first_name: string | null
  last_name: string | null
  display_name: string | null
  profile_photo_url: string | null
  general_position: string | null
}

interface LiveGoal {
  id: string
  team: 'A' | 'B'
  minute: number | null
  scorer_id: string | null
  scorer_name: string | null
  created_at: string
}

interface LiveMatch {
  id: string
  status: 'created' | 'full' | 'in_progress' | 'finished' | 'cancelled'
  match_date: string
  start_time: string
  started_at: string | null
  estimated_duration_minutes: number
  team_a_name: string | null
  team_b_name: string | null
  formation_a: string | null
  formation_b: string | null
  location_name: string | null
}

interface LiveState {
  match: LiveMatch
  participants: LiveParticipant[]
  goals: LiveGoal[]
}

function teamLabel(team: 'A' | 'B', m: LiveMatch): string {
  if (team === 'A') return m.team_a_name || 'Equipo A'
  return m.team_b_name || 'Equipo B'
}

// En los botones del veedor mostramos el nombre real y, si tiene apodo distinto,
// entre paréntesis: "Nombre Apellido (apodo)" — para que el veedor lo identifique.
function participantName(p: LiveParticipant): string {
  if (!p.user_id) return p.guest_name ?? 'Invitado'
  const full = `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || 'Jugador'
  if (p.display_name && p.display_name !== full) return `${full} (${p.display_name})`
  return full
}

function participantInitials(p: LiveParticipant): string {
  if (p.user_id) return `${p.first_name?.[0] ?? ''}${p.last_name?.[0] ?? ''}`.toUpperCase()
  return (p.guest_name ?? 'I').slice(0, 1).toUpperCase()
}

export function VeedorPage() {
  const { token } = useParams<{ token: string }>()
  const [state, setState] = useState<LiveState | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [veedorName, setVeedorName] = useState(() => localStorage.getItem('veedor_name') ?? '')

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const refresh = useCallback(async () => {
    if (!token) return
    const { data, error: err } = await supabase.rpc('get_live_by_viewer_token', { p_token: token })
    if (err) { setError(err.message); return }
    if (!data) { setNotFound(true); setState(null); return }
    setState(data as unknown as LiveState)
  }, [token])

  useEffect(() => {
    let active = true
    ;(async () => {
      await refresh()
      if (active) setLoading(false)
    })()
    const poll = setInterval(refresh, 5000)
    return () => { active = false; clearInterval(poll) }
  }, [refresh])

  // Timer derivado de started_at
  useEffect(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
    const startedAt = state?.match.started_at
    if (state?.match.status === 'in_progress' && startedAt) {
      const startMs = new Date(startedAt).getTime()
      const tick = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)))
      tick()
      timerRef.current = setInterval(tick, 1000)
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [state?.match.status, state?.match.started_at])

  function saveName(name: string) {
    setVeedorName(name)
    localStorage.setItem('veedor_name', name)
  }

  async function startMatch() {
    if (!token || busy) return
    setBusy(true); setError(null)
    const { error: err } = await supabase.rpc('veedor_start_match', { p_token: token })
    setBusy(false)
    if (err) { setError(err.message); return }
    await refresh()
  }

  async function scoreGoal(team: 'A' | 'B', scorer?: { user_id: string | null; guest_name: string | null }) {
    if (!token || busy) return
    setBusy(true); setError(null)
    const minute = Math.floor(elapsedSeconds / 60)
    const scorerName = scorer && !scorer.user_id ? (scorer.guest_name ?? null) : null
    const { error: err } = await supabase.rpc('veedor_score_goal', {
      p_token: token,
      p_team: team,
      p_minute: minute,
      p_scorer_id: scorer?.user_id ?? null,
      p_scorer_name: scorerName,
    })
    setBusy(false)
    if (err) { setError(err.message); return }
    await refresh()
  }

  async function finishMatch() {
    if (!token || busy) return
    if (!confirm('¿Finalizar el partido? El resultado se calcula con los goles cargados.')) return
    setBusy(true); setError(null)
    const { error: err } = await supabase.rpc('veedor_finish_match', { p_token: token })
    setBusy(false)
    if (err) { setError(err.message); return }
    await refresh()
  }

  async function undoLastGoal() {
    if (!token || busy) return
    setBusy(true); setError(null)
    const { error: err } = await supabase.rpc('veedor_undo_last_goal', { p_token: token })
    setBusy(false)
    if (err) { setError(err.message); return }
    await refresh()
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (notFound || !state) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center px-4">
        <p className="text-red-400 text-center">Enlace de veedor inválido o expirado.</p>
      </div>
    )
  }

  const { match, participants, goals } = state
  const scoreA = goals.filter(g => g.team === 'A').length
  const scoreB = goals.filter(g => g.team === 'B').length
  const nameA = teamLabel('A', match)
  const nameB = teamLabel('B', match)

  const matchStartMs = new Date(`${match.match_date}T${match.start_time}`).getTime()
  const canStart = Date.now() >= matchStartMs - 15 * 60 * 1000

  const targetSeconds = match.estimated_duration_minutes * 60
  const isOvertime = elapsedSeconds > targetSeconds
  const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')
  const ss = String(elapsedSeconds % 60).padStart(2, '0')

  const teamA = participants.filter(p => p.team === 'A')
  const teamB = participants.filter(p => p.team === 'B')

  const goalScorerName = (g: LiveGoal): string => {
    if (g.scorer_id) {
      const p = participants.find(pp => pp.user_id === g.scorer_id)
      return p ? (p.last_name ?? participantName(p)) : 'Gol'
    }
    return g.scorer_name ?? 'Gol'
  }
  const timeline = [...goals].sort((a, b) => (b.minute ?? 0) - (a.minute ?? 0) || (b.created_at > a.created_at ? 1 : -1))

  // Adaptar los participantes del veedor a la forma que espera LivePitch
  const pitchParticipants = participants.map(p => ({
    id: p.id,
    match_id: match.id,
    user_id: p.user_id,
    guest_name: p.guest_name,
    role_in_match: 'player',
    attendance_status: 'confirmed',
    team: p.team,
    slot_index: p.slot_index,
    created_at: '',
    users: p.user_id
      ? { id: p.user_id, first_name: p.first_name ?? '', last_name: p.last_name ?? '', display_name: p.display_name, profile_photo_url: p.profile_photo_url, general_position: p.general_position ?? 'midfielder' }
      : null,
  })) as unknown as MatchParticipantWithUser[]

  // Goles por fila de participante (registrado: por user_id; invitado: por nombre)
  const goalsByParticipant: Record<string, number> = {}
  for (const g of goals) {
    const p = g.scorer_id
      ? participants.find(pp => pp.user_id === g.scorer_id)
      : (g.scorer_name ? participants.find(pp => !pp.user_id && pp.guest_name === g.scorer_name) : undefined)
    if (p) goalsByParticipant[p.id] = (goalsByParticipant[p.id] ?? 0) + 1
  }

  const PlayerButton = ({ p }: { p: LiveParticipant }) => (
    <button
      onClick={() => scoreGoal(p.team as 'A' | 'B', p)}
      disabled={busy}
      className="flex items-center gap-2 w-full bg-white/5 hover:bg-white/10 disabled:opacity-50 rounded-lg px-2.5 py-2 transition-colors text-left"
    >
      <div className="w-7 h-7 rounded-full overflow-hidden bg-gray-800 flex items-center justify-center shrink-0">
        {p.profile_photo_url
          ? <img src={p.profile_photo_url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          : <span className="text-white text-[9px] font-bold">{participantInitials(p)}</span>}
      </div>
      <span className="text-white text-xs font-medium truncate">{participantName(p)}</span>
    </button>
  )

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col pb-10">
      <div className="px-4 pt-8 pb-3 flex items-center justify-between">
        <span className="text-emerald-400 text-sm font-bold">⚽ PlayOS · Veedor</span>
        {match.status === 'in_progress' && (
          <span className="text-xs font-medium px-2 py-1 rounded-full bg-blue-500/20 text-blue-400 animate-pulse">EN VIVO</span>
        )}
      </div>

      {/* Nombre del veedor (opcional, cosmético) */}
      <div className="px-4 pb-3">
        <input
          value={veedorName}
          onChange={e => saveName(e.target.value)}
          placeholder="Tu nombre (opcional)"
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 text-sm"
        />
      </div>

      {error && (
        <div className="mx-4 mb-3 bg-red-500/10 border border-red-500/30 rounded-xl p-3">
          <p className="text-red-300 text-sm">{error}</p>
        </div>
      )}

      {/* Estado previo al inicio */}
      {(match.status === 'created' || match.status === 'full') && (
        <div className="px-4 py-6 text-center space-y-4">
          <p className="text-white text-lg font-semibold">{match.location_name ?? 'Partido'}</p>
          <p className="text-gray-400 text-sm">Cuando empiece el partido, iniciálo para registrar los goles.</p>
          <button
            onClick={startMatch}
            disabled={busy || !canStart}
            className="w-full bg-blue-500 hover:bg-blue-600 disabled:opacity-50 text-white font-semibold rounded-xl py-3 transition-colors"
          >
            {canStart ? (busy ? 'Iniciando...' : 'Iniciar partido') : 'Disponible 15 min antes'}
          </button>
        </div>
      )}

      {match.status === 'finished' && (
        <div className="px-4 py-6 text-center">
          <p className="text-gray-300">El partido finalizó.</p>
        </div>
      )}

      {match.status === 'cancelled' && (
        <div className="px-4 py-6 text-center">
          <p className="text-gray-300">El partido fue cancelado.</p>
        </div>
      )}

      {/* En juego */}
      {match.status === 'in_progress' && (
        <>
          <div className="text-center py-2">
            <p className={`text-5xl font-mono font-bold ${isOvertime ? 'text-amber-400' : 'text-white'}`}>{mm}:{ss}</p>
            <p className="text-gray-500 text-xs mt-1">{match.location_name} · {match.estimated_duration_minutes} min</p>
          </div>

          <div className="flex items-center justify-center gap-8 py-3">
            <div className="text-center">
              <p className="text-blue-400 text-sm font-semibold mb-1">{nameA}</p>
              <p className="text-6xl font-bold text-white">{scoreA}</p>
            </div>
            <p className="text-gray-600 text-3xl font-light">–</p>
            <div className="text-center">
              <p className="text-orange-400 text-sm font-semibold mb-1">{nameB}</p>
              <p className="text-6xl font-bold text-white">{scoreB}</p>
            </div>
          </div>

          <div className="px-4 space-y-4">
            {/* Cancha — tocar al jugador que convirtió */}
            <LivePitch
              participants={pitchParticipants}
              formationA={match.formation_a}
              formationB={match.formation_b}
              teamAName={nameA}
              teamBName={nameB}
              goalsByParticipant={goalsByParticipant}
              canScore={!busy}
              onScore={(p) => scoreGoal(p.team as 'A' | 'B', { user_id: p.user_id, guest_name: p.guest_name })}
            />

            {/* Cargar gol por jugador (botones rápidos) */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <p className="text-blue-400 text-xs font-semibold px-1">{nameA}</p>
                {teamA.map(p => <PlayerButton key={p.id} p={p} />)}
                <button
                  onClick={() => scoreGoal('A')}
                  disabled={busy}
                  className="w-full bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 text-xs font-medium rounded-lg py-2 disabled:opacity-50 transition-colors"
                >
                  ⚽ Gol {nameA} sin autor
                </button>
              </div>
              <div className="space-y-1.5">
                <p className="text-orange-400 text-xs font-semibold px-1">{nameB}</p>
                {teamB.map(p => <PlayerButton key={p.id} p={p} />)}
                <button
                  onClick={() => scoreGoal('B')}
                  disabled={busy}
                  className="w-full bg-orange-500/15 hover:bg-orange-500/25 text-orange-300 text-xs font-medium rounded-lg py-2 disabled:opacity-50 transition-colors"
                >
                  ⚽ Gol {nameB} sin autor
                </button>
              </div>
            </div>

            {goals.length > 0 && (
              <button
                onClick={undoLastGoal}
                disabled={busy}
                className="w-full text-red-400 hover:text-red-300 disabled:opacity-50 text-sm font-medium py-2 transition-colors"
              >
                Deshacer último gol
              </button>
            )}

            {/* Incidencias */}
            {timeline.length > 0 && (
              <div>
                <p className="text-gray-500 text-xs font-medium mb-2">INCIDENCIAS</p>
                <div className="space-y-2">
                  {timeline.map(g => (
                    <div key={g.id} className="flex items-center text-sm">
                      <div className="flex-1 text-right pr-3">
                        {g.team === 'A' && (
                          <span className="text-gray-300">
                            <span className="text-gray-500 text-xs mr-1">{g.minute ?? 0}&apos;</span>
                            ⚽ {goalScorerName(g)}
                          </span>
                        )}
                      </div>
                      <div className="w-px self-stretch bg-gray-800" />
                      <div className="flex-1 text-left pl-3">
                        {g.team === 'B' && (
                          <span className="text-gray-300">
                            ⚽ {goalScorerName(g)}
                            <span className="text-gray-500 text-xs ml-1">{g.minute ?? 0}&apos;</span>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={finishMatch}
              disabled={busy}
              className="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-semibold rounded-xl py-3 transition-colors"
            >
              Finalizar partido
            </button>
          </div>
        </>
      )}
    </div>
  )
}
