import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { Calendar, Clock, MapPin, Trophy } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { PlayerVoting } from '@/components/match/PlayerVoting'
import { Spinner } from '@/components/ui/Spinner'
import { rateableParticipants, winnerFromScore } from '@/utils/matchStats'
import { teamName } from '@/utils/formations'
import { formatMatchDate, isoDate } from '@/utils/formatters'
import type { MatchParticipantWithUser, EventWithDetails } from '@/types/app.types'
import type { Database } from '@/types/database.types'

type Match = Database['public']['Tables']['matches']['Row']
type Goal = Database['public']['Tables']['goals']['Row']
type WinningTeam = 'A' | 'B' | 'draw'

function getNextMatchDate(event: EventWithDetails, matchDate: string): string | null {
  if (event.event_type !== 'recurring' || event.day_of_week == null) return null
  const minDaysLater = event.frequency === 'biweekly' ? 8 : 1
  const base = new Date(matchDate + 'T12:00:00')
  base.setDate(base.getDate() + minDaysLater)
  while (base.getDay() !== event.day_of_week) {
    base.setDate(base.getDate() + 1)
  }
  return isoDate(base)
}

export function FinalizeMatchPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuthStore()

  const [match, setMatch] = useState<Match | null>(null)
  const [event, setEvent] = useState<EventWithDetails | null>(null)
  const [goals, setGoals] = useState<Goal[]>([])
  const [confirmed, setConfirmed] = useState<MatchParticipantWithUser[]>([])
  const [loading, setLoading] = useState(true)

  // Step: 'finalize' | 'ratings' | 'next_match'
  const [step, setStep] = useState<'finalize' | 'ratings' | 'next_match'>('finalize')

  // Finalize form
  const [winningTeam, setWinningTeam] = useState<WinningTeam | ''>('')
  const [finalScore, setFinalScore] = useState('')
  const [absentIds, setAbsentIds] = useState<Set<string>>(new Set())
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isAdmin = match?.created_by === session?.user.id

  useEffect(() => {
    if (!id) return

    async function load() {
      const [{ data: matchData }, { data: goalData }, { data: participantData }] = await Promise.all([
        supabase.from('matches').select('*').eq('id', id!).single(),
        supabase.from('goals').select('*').eq('match_id', id!),
        supabase.from('match_participants').select('*, users(*)').eq('match_id', id!).eq('attendance_status', 'confirmed'),
      ])

      if (matchData) {
        setMatch(matchData)
        const scoreA = (goalData ?? []).filter((g) => g.team === 'A').length
        const scoreB = (goalData ?? []).filter((g) => g.team === 'B').length
        setFinalScore(`${scoreA}-${scoreB}`)
        if (scoreA > scoreB) setWinningTeam('A')
        else if (scoreB > scoreA) setWinningTeam('B')
        else setWinningTeam('draw')

        if (matchData.event_id) {
          const { data: ev } = await supabase.from('events').select('*').eq('id', matchData.event_id).single()
          if (ev) setEvent(ev as EventWithDetails)
        }
      }

      setGoals(goalData ?? [])
      setConfirmed((participantData as unknown as MatchParticipantWithUser[]) ?? [])
      setLoading(false)
    }

    load()
  }, [id])

  // El ganador sigue al resultado escrito. Antes eran dos campos sueltos: se
  // podía tipear 11-8 y dejar "Empate" seleccionado, y los puntos salían de
  // empate para todos.
  function handleScoreChange(value: string) {
    setFinalScore(value)
    const derived = winnerFromScore(value)
    if (derived) setWinningTeam(derived)
  }

  function toggleAbsent(userId: string) {
    setAbsentIds((prev) => {
      const next = new Set(prev)
      next.has(userId) ? next.delete(userId) : next.add(userId)
      return next
    })
  }

  async function handleFinalize() {
    if (!id || !match) return
    if (!winningTeam) { setError('Seleccioná el resultado.'); return }
    setSubmitting(true)
    setError(null)

    if (absentIds.size > 0) {
      await Promise.all(
        [...absentIds].map((userId) =>
          supabase
            .from('match_participants')
            .update({ attendance_status: 'absent' })
            .eq('match_id', id)
            .eq('user_id', userId),
        ),
      )
    }

    // Tiempo total jugado = lo que marcaba el contador del vivo al finalizar
    const durationPlayed = match.started_at
      ? Math.floor((Date.now() - new Date(match.started_at).getTime()) / 1000)
      : null

    const { error: err } = await supabase
      .from('matches')
      .update({
        status: 'finished',
        winning_team: winningTeam as WinningTeam,
        final_score: finalScore || null,
        duration_played_seconds: durationPlayed,
        finished_at: new Date().toISOString(),
      })
      .eq('id', id)

    if (err) {
      setError(err.message)
      setSubmitting(false)
      return
    }

    await supabase.rpc('recalc_points_for_match', { p_match_id: id })

    setSubmitting(false)
    setStep('ratings')
  }

  function goNext() {
    // After voting: admin of a recurring event can create the next match; otherwise back to detail
    if (isAdmin && event && event.event_type === 'recurring' && match) {
      const nextDate = getNextMatchDate(event, match.match_date)
      if (nextDate) {
        setStep('next_match')
        return
      }
    }
    navigate(`/matches/${id}`)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (!match) {
    return (
      <div className="min-h-screen bg-canvas">
        <PageHeader title="Finalizar partido" />
        <p className="text-live p-4">Partido no encontrado.</p>
      </div>
    )
  }

  const scoreA = goals.filter((g) => g.team === 'A').length
  const scoreB = goals.filter((g) => g.team === 'B').length
  // Los equipos se llaman como los llamó el organizador, acá y en todos lados.
  const nameA = teamName('A', match.team_a_name, match.team_b_name)
  const nameB = teamName('B', match.team_a_name, match.team_b_name)
  // Guests have no account, so they aren't rated or tracked for attendance
  const scoreWinner = winnerFromScore(finalScore)
  const othersToRate = rateableParticipants(confirmed).filter((p) => p.user_id !== session?.user.id)
  const rateableConfirmed = rateableParticipants(confirmed)

  // — Next match step —
  if (step === 'next_match' && event && match) {
    const nextDate = getNextMatchDate(event, match.match_date)
    const nextDateFormatted = nextDate ? formatMatchDate(nextDate) : ''
    const params = new URLSearchParams({ event_id: event.id })
    if (nextDate) params.set('match_date', nextDate)
    if (event.start_time) params.set('start_time', event.start_time)

    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
        <div className="w-full max-w-sm space-y-6">
          <div className="text-center">
            <Trophy size={30} className="text-accent mx-auto mb-3" />
            <h2 className="text-fg text-xl font-bold">Partido finalizado</h2>
            <p className="text-fg-muted text-sm mt-1">¿Creamos el partido de la próxima fecha?</p>
          </div>

          <div className="rounded-card border border-border bg-surface p-4 space-y-2">
            <p className="text-sm font-semibold text-fg">{event.event_name}</p>
            {nextDate && (
              <p className="flex items-center gap-2 text-sm text-fg-muted capitalize">
                <Calendar size={14} className="shrink-0" /> {nextDateFormatted}
              </p>
            )}
            {event.start_time && (
              <p className="flex items-center gap-2 text-sm text-fg-muted">
                <Clock size={14} className="shrink-0" />
                <span className="tabular">{event.start_time.slice(0, 5)}</span>
              </p>
            )}
            {event.location_name && (
              <p className="flex items-center gap-2 text-sm text-fg-muted">
                <MapPin size={14} className="shrink-0" /> {event.location_name}
              </p>
            )}
          </div>

          <div className="space-y-3">
            <button
              onClick={() => navigate(`/matches/new?${params.toString()}`)}
              className="w-full bg-accent hover:bg-accent-hover text-on-accent font-semibold rounded-xl py-3.5 transition-colors"
            >
              Crear próximo partido
            </button>
            <button
              onClick={() => navigate(`/matches/${id}`)}
              className="w-full text-fg-muted hover:text-fg text-sm py-2 transition-colors"
            >
              Ahora no
            </button>
          </div>
        </div>
      </div>
    )
  }

  // — Ratings step (the organizer's own vote) —
  if (step === 'ratings') {
    return (
      <div className="min-h-screen bg-canvas">
        <PageHeader title="Valorar jugadores" />
        <div className="px-4 py-6">
          {session && (
            <PlayerVoting
              matchId={id!}
              raterId={session.user.id}
              rateablePlayers={othersToRate}
              existingVotes={null}
              onDone={goNext}
            />
          )}
        </div>
      </div>
    )
  }

  // — Finalize step —
  return (
    <div className="min-h-screen bg-canvas">
      <PageHeader title="Finalizar partido" />

      <div className="px-4 py-6 space-y-6">
        {/* Auto score */}
        <div className="bg-surface rounded-xl p-4 text-center">
          <p className="text-fg-muted text-xs mb-2">RESULTADO REGISTRADO</p>
          <p className="text-fg text-4xl font-bold">
            {scoreA} – {scoreB}
          </p>
          <p className="text-fg-muted text-xs mt-1">{nameA} – {nameB}</p>
        </div>

        {/* Manual override */}
        <div className="space-y-3">
          <p className="text-fg-muted text-sm font-medium">Resultado final</p>
          <input
            value={finalScore}
            onChange={(e) => handleScoreChange(e.target.value)}
            placeholder="2-1"
            className="w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-fg placeholder:text-fg-muted focus:outline-none focus:border-accent"
          />
          <p className="text-2xs text-fg-muted">
            Si lo corregís a mano, el ganador se ajusta solo.
          </p>
        </div>

        {/* Winning team */}
        <div className="space-y-3">
          <p className="text-fg-muted text-sm font-medium">Ganador</p>
          <div className="grid grid-cols-3 gap-2">
            {(['A', 'B', 'draw'] as const).map((opt) => (
              <button
                key={opt}
                onClick={() => setWinningTeam(opt)}
                className={`py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  winningTeam === opt
                    ? 'bg-accent text-on-accent'
                    : 'bg-surface-2 text-fg-muted hover:text-fg'
                }`}
              >
                {opt === 'A' ? nameA : opt === 'B' ? nameB : 'Empate'}
              </button>
            ))}
          </div>

          {/* Se puede forzar un ganador distinto (un walkover, por ejemplo),
              pero no en silencio: así se guardó un 11-8 como empate. */}
          {scoreWinner && winningTeam && scoreWinner !== winningTeam && (
            <div className="rounded-card border border-attention/30 bg-attention/10 px-3 py-2.5">
              <p className="text-xs text-attention">
                El resultado <span className="tabular">{finalScore}</span> dice{' '}
                {scoreWinner === 'draw' ? 'empate' : `que ganó ${scoreWinner === 'A' ? nameA : nameB}`}, y elegiste{' '}
                {winningTeam === 'draw' ? 'empate' : winningTeam === 'A' ? nameA : nameB}. Los puntos se
                calculan con lo que elijas acá.
              </p>
            </div>
          )}
        </div>

        {/* Absent marking — registered players only */}
        {rateableConfirmed.length > 0 && (
          <div className="space-y-3">
            <p className="text-fg-muted text-sm font-medium">Marcar ausentes</p>
            <div className="space-y-2">
              {rateableConfirmed.map((p) => (
                <label
                  key={p.id}
                  className="flex items-center gap-3 bg-surface rounded-xl px-4 py-3 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={!!p.user_id && absentIds.has(p.user_id)}
                    onChange={() => p.user_id && toggleAbsent(p.user_id)}
                    className="accent-live w-4 h-4"
                  />
                  <span className="text-fg text-sm">
                    {p.users!.first_name} {p.users!.last_name}
                  </span>
                  <span className="text-fg-muted text-xs">@{p.users!.username}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {error && <p className="text-live text-sm">{error}</p>}

        <button
          onClick={handleFinalize}
          disabled={submitting}
          className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-on-accent font-semibold rounded-lg py-3 transition-colors"
        >
          {submitting ? 'Finalizando...' : 'Confirmar resultado'}
        </button>
      </div>
    </div>
  )
}
