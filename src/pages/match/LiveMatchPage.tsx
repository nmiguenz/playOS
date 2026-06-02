import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { LivePitch } from '@/components/match/LivePitch'
import { WinTrend } from '@/components/match/WinTrend'
import { Spinner } from '@/components/ui/Spinner'
import { teamName } from '@/utils/formations'
import { participantShortName, participantInitials, participantPhoto } from '@/utils/participants'
import { topScorers } from '@/utils/matchStats'
import type { Database } from '@/types/database.types'
import type { MatchParticipantWithUser } from '@/types/app.types'

type Match = Database['public']['Tables']['matches']['Row']
type Goal = Database['public']['Tables']['goals']['Row']

export function LiveMatchPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuthStore()

  const [match, setMatch] = useState<Match | null>(null)
  const [goals, setGoals] = useState<Goal[]>([])
  const [participants, setParticipants] = useState<MatchParticipantWithUser[]>([])
  const [loading, setLoading] = useState(true)
  const [isOrganizer, setIsOrganizer] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<{ text: string; goalId: string } | null>(null)

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const toastRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!id) return

    async function load() {
      const [{ data: matchData }, { data: goalData }, { data: partData }] = await Promise.all([
        supabase.from('matches').select('*').eq('id', id!).single(),
        supabase.from('goals').select('*').eq('match_id', id!).order('created_at', { ascending: true }),
        supabase.from('match_participants').select('*, users(*)').eq('match_id', id!).eq('attendance_status', 'confirmed'),
      ])

      if (matchData) {
        // Control de acceso: solo el organizador, los jugadores confirmados, o
        // —si el partido pertenece a un evento— los miembros activos del evento.
        const uid = session?.user.id
        const isOrg = matchData.created_by === uid
        const isConfirmed = (partData ?? []).some(p => p.user_id === uid)
        let isEventMember = false
        if (!isOrg && !isConfirmed && matchData.event_id && uid) {
          const { data: mem } = await supabase
            .from('event_members').select('id')
            .eq('event_id', matchData.event_id).eq('user_id', uid).eq('status', 'active')
            .maybeSingle()
          isEventMember = !!mem
        }
        if (!isOrg && !isConfirmed && !isEventMember) {
          navigate('/', { replace: true })
          return
        }

        setMatch(matchData)
        setIsOrganizer(isOrg)
        if (matchData.started_at) {
          const startMs = new Date(matchData.started_at).getTime()
          const tick = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)))
          tick()
          timerRef.current = setInterval(tick, 1000)
        }
      }
      setParticipants((partData as unknown as MatchParticipantWithUser[]) ?? [])
      setGoals(goalData ?? [])
      setLoading(false)
    }

    load()

    const channel = supabase
      .channel(`goals:${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'goals', filter: `match_id=eq.${id}` },
        () => {
          supabase.from('goals').select('*').eq('match_id', id!).order('created_at', { ascending: true })
            .then(({ data }) => setGoals(data ?? []))
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
      if (timerRef.current) clearInterval(timerRef.current)
      if (toastRef.current) clearTimeout(toastRef.current)
    }
  }, [id, session?.user.id])

  function showToast(text: string, goalId: string, ms = 4500) {
    setToast({ text, goalId })
    if (toastRef.current) clearTimeout(toastRef.current)
    toastRef.current = setTimeout(() => setToast(null), ms)
  }

  async function scoreGoal(team: 'A' | 'B', scorer?: MatchParticipantWithUser) {
    if (!id || busy) return
    setBusy(true)
    const minute = Math.floor(elapsedSeconds / 60)
    // Registered scorer → scorer_id; guest scorer → scorer_name
    const scorerName = scorer && !scorer.users ? (scorer.guest_name ?? null) : null
    const { data, error } = await supabase
      .from('goals')
      .insert({ match_id: id, team, minute, scorer_id: scorer?.user_id ?? null, scorer_name: scorerName })
      .select()
      .single()
    setBusy(false)
    if (error) {
      showToast(`No se pudo registrar el gol: ${error.message}`, '', 6000)
      return
    }
    if (data) {
      // Refresh immediately so the score updates even if realtime is delayed
      const { data: gd } = await supabase.from('goals').select('*').eq('match_id', id).order('created_at', { ascending: true })
      if (gd) setGoals(gd)
      const who = scorer ? participantShortName(scorer) : teamName(team, match?.team_a_name ?? null, match?.team_b_name ?? null)
      showToast(`⚽ Gol de ${who} · ${minute}'`, data.id)
    }
  }

  async function undoGoal(goalId: string) {
    await supabase.from('goals').delete().eq('id', goalId)
    setToast(null)
  }

  // Botón persistente para el organizador: borra el gol más reciente del partido.
  async function undoLastGoal() {
    if (!id || busy || goals.length === 0) return
    setBusy(true)
    const last = goals[goals.length - 1]
    await supabase.from('goals').delete().eq('id', last.id)
    const { data: gd } = await supabase.from('goals').select('*').eq('match_id', id)
      .order('created_at', { ascending: true })
    if (gd) setGoals(gd)
    setToast(null)
    setBusy(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (!match) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <p className="text-red-400">Partido no encontrado.</p>
      </div>
    )
  }

  const scoreA = goals.filter(g => g.team === 'A').length
  const scoreB = goals.filter(g => g.team === 'B').length
  const nameA = teamName('A', match.team_a_name, match.team_b_name)
  const nameB = teamName('B', match.team_a_name, match.team_b_name)
  const liveScorers = topScorers(goals, participants)

  const targetSeconds = match.estimated_duration_minutes * 60
  const isOvertime = elapsedSeconds > targetSeconds
  const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')
  const ss = String(elapsedSeconds % 60).padStart(2, '0')
  const over = Math.max(0, elapsedSeconds - targetSeconds)
  const omm = String(Math.floor(over / 60)).padStart(2, '0')
  const oss = String(over % 60).padStart(2, '0')

  // Goals per participant row id (registered: match by user_id; guest: match by scorer_name)
  const goalsByParticipant: Record<string, number> = {}
  for (const g of goals) {
    const p = g.scorer_id
      ? participants.find(pp => pp.user_id === g.scorer_id)
      : (g.scorer_name ? participants.find(pp => !pp.user_id && pp.guest_name === g.scorer_name) : undefined)
    if (p) goalsByParticipant[p.id] = (goalsByParticipant[p.id] ?? 0) + 1
  }
  const goalScorerName = (g: Goal) => {
    if (g.scorer_id) return participants.find(p => p.user_id === g.scorer_id)?.users?.last_name ?? 'Gol'
    return g.scorer_name ?? 'Gol'
  }

  const timeline = [...goals].sort((a, b) => (b.minute ?? 0) - (a.minute ?? 0) || (b.created_at > a.created_at ? 1 : -1))

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col pb-8">
      {/* Header */}
      <div className="px-4 pt-8 pb-4 flex items-center justify-between">
        <button onClick={() => navigate(`/matches/${match.id}`)} className="text-gray-400 hover:text-white transition-colors text-sm">
          ← Volver
        </button>
        <span className="text-xs font-medium px-2 py-1 rounded-full bg-blue-500/20 text-blue-400 animate-pulse">EN VIVO</span>
      </div>

      {/* Timer */}
      <div className="text-center py-3">
        <p className={`text-5xl font-mono font-bold transition-colors ${isOvertime ? 'text-amber-400' : 'text-white'}`}>{mm}:{ss}</p>
        {isOvertime ? (
          <p className="text-amber-400 text-xs mt-1 font-semibold uppercase tracking-wide">Tiempo adicional +{omm}:{oss}</p>
        ) : (
          <p className="text-gray-500 text-xs mt-1">{match.location_name} · {match.estimated_duration_minutes} min</p>
        )}
      </div>

      {/* Score */}
      <div className="flex items-center justify-center gap-8 pb-4">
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

      {/* Goleadores en vivo */}
      {liveScorers.length > 0 && (
        <div className="px-4 pb-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-gray-500 text-[10px] uppercase font-semibold shrink-0">⚽ Goleadores</span>
            {liveScorers.map(s => (
              <div
                key={s.key}
                className={`shrink-0 flex items-center gap-1.5 rounded-full pl-1 pr-2.5 py-1 border ${s.team === 'A' ? 'border-blue-500/40 bg-blue-500/10' : 'border-orange-500/40 bg-orange-500/10'}`}
              >
                <div className="w-6 h-6 rounded-full overflow-hidden bg-gray-800 flex items-center justify-center">
                  {s.participant && participantPhoto(s.participant)
                    ? <img src={participantPhoto(s.participant)!} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    : <span className="text-white text-[9px] font-bold">{s.participant ? participantInitials(s.participant) : '⚽'}</span>}
                </div>
                <span className="text-white text-xs font-medium whitespace-nowrap">{s.name}</span>
                {s.count > 1 && <span className="text-white text-[10px] font-bold bg-white/15 rounded-full px-1.5">×{s.count}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="px-4 space-y-5">
        {/* Pitch */}
        <LivePitch
          participants={participants}
          formationA={match.formation_a}
          formationB={match.formation_b}
          teamAName={nameA}
          teamBName={nameB}
          goalsByParticipant={goalsByParticipant}
          canScore={isOrganizer && match.status === 'in_progress'}
          onScore={(p) => scoreGoal(p.team as 'A' | 'B', p)}
        />

        {/* Gol a favor del equipo sin asignar autor — fallback del organizador */}
        {isOrganizer && match.status === 'in_progress' && (
          <div className="space-y-1.5">
            <p className="text-gray-500 text-[11px] px-1">Gol a favor sin asignar quién lo hizo</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => scoreGoal('A')}
                disabled={busy}
                className="bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 text-sm font-medium rounded-lg py-2 disabled:opacity-50 transition-colors"
              >
                ⚽ Gol {nameA}
              </button>
              <button
                onClick={() => scoreGoal('B')}
                disabled={busy}
                className="bg-orange-500/15 hover:bg-orange-500/25 text-orange-300 text-sm font-medium rounded-lg py-2 disabled:opacity-50 transition-colors"
              >
                ⚽ Gol {nameB}
              </button>
            </div>
          </div>
        )}

        {/* Win trend */}
        {(scoreA > 0 || scoreB > 0) && (
          <WinTrend
            goals={goals.map(g => ({ team: g.team, minute: g.minute }))}
            scoreA={scoreA}
            scoreB={scoreB}
            elapsedMin={Math.floor(elapsedSeconds / 60)}
            totalMin={match.estimated_duration_minutes}
            teamAName={nameA}
            teamBName={nameB}
          />
        )}

        {/* Incident timeline — local left, visitante right */}
        {timeline.length > 0 && (
          <div>
            <p className="text-gray-500 text-xs font-medium mb-2">INCIDENCIAS</p>
            <div className="space-y-2">
              {timeline.map((g) => (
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

        {/* Finalize — organizer only */}
        {isOrganizer && match.status === 'in_progress' && goals.length > 0 && (
          <button
            onClick={undoLastGoal}
            disabled={busy}
            className="w-full text-red-400 hover:text-red-300 disabled:opacity-50 text-sm font-medium py-2 transition-colors"
          >
            Deshacer último gol
          </button>
        )}

        {isOrganizer && match.status === 'in_progress' && (
          <button
            onClick={() => navigate(`/matches/${match.id}/finalize`)}
            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl py-3 transition-colors"
          >
            Finalizar partido
          </button>
        )}
      </div>

      {/* Goal toast with undo */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-gray-800 border border-white/10 rounded-full pl-4 pr-2 py-2 flex items-center gap-3 shadow-2xl max-w-[90vw]">
          <span className="text-white text-sm font-medium truncate">{toast.text}</span>
          {toast.goalId && (
            <button
              onClick={() => undoGoal(toast.goalId)}
              className="shrink-0 text-red-400 hover:text-red-300 text-xs font-semibold bg-red-500/15 rounded-full px-3 py-1 transition-colors"
            >
              Deshacer
            </button>
          )}
        </div>
      )}
    </div>
  )
}
