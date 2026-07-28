import { useEffect, useState, useRef, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { MapPin, ChevronDown, ChevronUp, Check, X, Settings } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { formatMatchDate, formatTime, formatPosition, formatDuration } from '@/utils/formatters'
import { teamName, teamSizes, rowsForTeam, fitFormation } from '@/utils/formations'
import {
  emptyMetrics, buildBalancedPlayers, balancedAssign, teamBalanceSummary,
  type BalancedPlayer,
} from '@/utils/teamBalance'
import { participantFullName, participantShortName, participantInitials, participantPhoto } from '@/utils/participants'
import { findConfirmedOverlap, overlapMessage } from '@/utils/overlap'
import { matchPointsBreakdown, topScorerUserIds } from '@/utils/points'
import { loadEventInsights, type EventInsights } from '@/utils/eventInsights'
import { adjustedAttendance, NEUTRAL_ATTENDANCE } from '@/utils/attendance'
import { PointsInfoButton } from '@/components/points/PointsInfoModal'
import { AttendanceInfoButton } from '@/components/match/AttendanceInfoModal'
import { Spinner } from '@/components/ui/Spinner'
import {
  rateableParticipants, ratingsRevealed, averageByPlayer, computeMvps, topScorers, votersCount,
  type RatingRow,
} from '@/utils/matchStats'
import { FormationBoard, type Assign } from '@/components/match/FormationBoard'
import { TeamBalancePanel } from '@/components/match/TeamBalancePanel'
import { PlayerVoting } from '@/components/match/PlayerVoting'
import { GoalTimeline } from '@/components/match/GoalTimeline'
import { WinnerPhoto } from '@/components/match/WinnerPhoto'
import { ScoreEvolution } from '@/components/match/ScoreEvolution'
import { TeamRatings, type TeamRatingEntry } from '@/components/match/TeamRatings'
import type { MatchWithDetails, MatchParticipantWithUser } from '@/types/app.types'
import type { Database } from '@/types/database.types'

type UserRow = Database['public']['Tables']['users']['Row']
type EventMemberRow = Database['public']['Tables']['event_members']['Row'] & { users: UserRow }
type Goal = Database['public']['Tables']['goals']['Row']

const VOTING_WINDOW_HOURS = 24

// El armado equilibrado necesita historial: por debajo de estos mínimos se usa
// el reparto aleatorio por posición de siempre.
const MIN_MATCHES_FOR_BALANCE = 5
const MIN_PLAYERS_FOR_BALANCE = 4

const STATUS_LABEL: Record<string, string> = {
  created: 'Abierto',
  full: 'Completo',
  in_progress: 'En juego',
  finished: 'Finalizado',
  cancelled: 'Cancelado',
}

const STATUS_COLOR: Record<string, string> = {
  created: 'bg-emerald-500/20 text-emerald-400',
  full: 'bg-yellow-500/20 text-yellow-400',
  in_progress: 'bg-blue-500/20 text-blue-400',
  finished: 'bg-gray-500/20 text-gray-400',
  cancelled: 'bg-red-500/20 text-red-400',
}

const ATTENDANCE_LABEL: Record<string, string> = {
  invited: 'Invitado',
  confirmed: 'Confirmado',
  declined: 'Rechazó',
  absent: 'Ausente',
  waitlist: 'En espera',
}

const ATTENDANCE_COLOR: Record<string, string> = {
  invited: 'text-yellow-400',
  confirmed: 'text-emerald-400',
  declined: 'text-red-400',
  absent: 'text-gray-400',
  waitlist: 'text-orange-400',
}

// Display grouping: confirmed first, then invited, waitlist, declined, absent
const STATUS_DISPLAY_ORDER: Record<string, number> = {
  confirmed: 0,
  invited: 1,
  waitlist: 2,
  declined: 3,
  absent: 4,
}

export function MatchDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuthStore()

  const [match, setMatch] = useState<MatchWithDetails | null>(null)
  const [participants, setParticipants] = useState<MatchParticipantWithUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // Invite by username
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<UserRow[]>([])
  const [searching, setSearching] = useState(false)

  // Guest player (not on the platform)
  const [guestName, setGuestName] = useState('')
  const [addingGuest, setAddingGuest] = useState(false)
  const [inviting, setInviting] = useState<string | null>(null)
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Copy link
  const [copied, setCopied] = useState(false)
  const [veedorCopied, setVeedorCopied] = useState(false)

  // ¿El usuario es admin del evento del partido? (para editar la foto del ganador)
  const [isEventAdmin, setIsEventAdmin] = useState(false)

  // Team formation
  const [showTeamFormation, setShowTeamFormation] = useState(false)

  // Attendance
  const [responding, setResponding] = useState(false)

  // Cancellation
  const [cancelling, setCancelling] = useState(false)

  // Event members (for event-linked matches)
  const [eventMembers, setEventMembers] = useState<EventMemberRow[]>([])

  // Low attendance warning (< 80% with ≤ 30 min to go)
  const [showLowAttendanceWarning, setShowLowAttendanceWarning] = useState(false)

  // Ratings for finished matches: userId → avg rating in this match
  const [ratings, setRatings] = useState<Record<string, number>>({})

  // Overall (all-time) average rating per participant: userId → avg
  const [playerRatings, setPlayerRatings] = useState<Record<string, number>>({})

  // Post-match voting: full rating rows (with rater_id), my own votes, goals, voting modal
  const [matchRatings, setMatchRatings] = useState<RatingRow[]>([])
  const [myVotes, setMyVotes] = useState<Record<string, number> | null>(null)
  const [goals, setGoals] = useState<Goal[]>([])
  const [showVoting, setShowVoting] = useState(false)

  // Promedio de asistencia ajustado de partidos anteriores del evento (prioridad invitados/lista de espera)
  const [attendanceScore, setAttendanceScore] = useState<Record<string, number>>({})
  // PJ por usuario en el evento (para ordenar la lista de asistentes)
  const [playedMap, setPlayedMap] = useState<Record<string, number>>({})

  // "La previa" — datos del evento para mostrar antes del partido (created/full)
  const [insights, setInsights] = useState<EventInsights | null>(null)

  // Inline slot expansion
  const [editingSlots, setEditingSlots] = useState(false)
  const [newSlots, setNewSlots] = useState<number | ''>('')
  const [savingSlots, setSavingSlots] = useState(false)

  // Collapsible lists
  const [showPlayers, setShowPlayers] = useState(true)
  const [showInvite, setShowInvite] = useState(false)

  // Admin confirm/cancel of a player (with a confirmation step)
  const [pendingAction, setPendingAction] = useState<{ participant: MatchParticipantWithUser; action: 'confirm' | 'cancel' } | null>(null)

  // Ticks every 30s so the "match time" prompt appears while the page is open
  const [nowTs, setNowTs] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNowTs(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])

  // ¿Soy admin del evento de este partido? (para editar la foto del ganador)
  useEffect(() => {
    const uid = session?.user.id
    if (!uid || !match?.event_id) { setIsEventAdmin(false); return }
    supabase
      .from('event_members')
      .select('role')
      .eq('event_id', match.event_id)
      .eq('user_id', uid)
      .eq('status', 'active')
      .maybeSingle()
      .then(({ data }) => setIsEventAdmin(data?.role === 'admin'))
  }, [match?.event_id, session?.user.id])

  // "La previa" — cargar insights del evento cuando el partido es de evento,
  // no está finalizado y hay confirmados.
  const confirmedUserIdsForPrevia = participants
    .filter(p => p.attendance_status === 'confirmed' && p.user_id)
    .map(p => p.user_id as string)
  const confirmedIdsKey = confirmedUserIdsForPrevia.join(',')
  useEffect(() => {
    if (!match?.event_id) { setInsights(null); return }
    if (match.status === 'finished' || match.status === 'cancelled') { setInsights(null); return }
    if (confirmedUserIdsForPrevia.length === 0) { setInsights(null); return }
    let cancelled = false
    loadEventInsights(match.event_id, confirmedUserIdsForPrevia).then(r => {
      if (!cancelled) setInsights(r)
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.event_id, match?.status, confirmedIdsKey])

  // Previa de equipos equilibrados. Se activa recién cuando el evento tiene
  // historial suficiente (MIN_MATCHES_FOR_BALANCE partidos finalizados); por
  // debajo de eso se usa el reparto aleatorio por posición de siempre.
  // Es determinista: todos los que miran el partido ven exactamente lo mismo,
  // y se recalcula solo a medida que confirman jugadores.
  const balancedConfirmed = participants.filter(p => p.attendance_status === 'confirmed')
  const balancedKey = balancedConfirmed.map(p => p.id).sort().join(',')
  const balanced = useMemo(() => {
    if (!match || !insights) return null
    if (insights.totalFinishedMatches < MIN_MATCHES_FOR_BALANCE) return null
    if (balancedConfirmed.length < MIN_PLAYERS_FOR_BALANCE) return null

    const players = balancedConfirmed.map(p => {
      const uid = p.user_id
      const metrics = emptyMetrics()
      if (uid) {
        metrics.ratingEventSum = (insights.ratingAvgByUser[uid] ?? 0) * (insights.ratingCountByUser[uid] ?? 0)
        metrics.ratingEventCount = insights.ratingCountByUser[uid] ?? 0
        metrics.ratingGlobalAvg = insights.globalByUser[uid]?.ratingAvg ?? null
        metrics.ratingGlobalCount = insights.globalByUser[uid]?.ratingCount ?? 0
        metrics.eventPoints = insights.eventPointsByUser[uid] ?? null
        metrics.globalPoints = p.users?.global_points ?? null
        metrics.goals = insights.goalsByUser[uid] ?? 0
        metrics.played = insights.playedByUser[uid] ?? 0
        metrics.committed = insights.committedByUser[uid] ?? 0
        const rec = insights.recordByUser[uid]
        if (rec) { metrics.wins = rec.g; metrics.draws = rec.e; metrics.losses = rec.p }
      }
      return { id: p.id, position: p.users?.general_position ?? 'midfielder', metrics }
    })

    const scored = buildBalancedPlayers(players)
    const [sizeA, sizeB] = teamSizes(balancedConfirmed.length)
    // Mismas formaciones que usa FormationBoard, para que los slot_index coincidan.
    const assign = balancedAssign(
      scored,
      rowsForTeam(fitFormation(match.formation_a, sizeA), sizeA),
      rowsForTeam(fitFormation(match.formation_b, sizeB), sizeB),
      match.id,
    )
    const byId: Record<string, (typeof scored)[number]> = {}
    for (const s of scored) byId[s.id] = s
    return { assign, byId }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.id, match?.formation_a, match?.formation_b, insights, balancedKey])

  // Reconverge el split invitado/espera según el plazo actual + prioridad.
  // El recálculo corre server-side (RPC recompute_invitations, SECURITY DEFINER)
  // porque toca filas de otros participantes. Idempotente: refresca solo si cambió.
  const recomputingRef = useRef(false)
  useEffect(() => {
    const uid = session?.user.id
    if (!match || !uid) return
    if (match.status !== 'created' && match.status !== 'full') return
    if (recomputingRef.current) return
    const amInvolved = match.created_by === uid || participants.some(p => p.user_id === uid)
    if (!amInvolved) return
    recomputingRef.current = true
    ;(async () => {
      try {
        await supabase.rpc('recompute_invitations', { p_match_id: match.id })
        const { data } = await supabase.from('match_participants').select('*, users(*)').eq('match_id', match.id)
        const fresh = (data as unknown as MatchParticipantWithUser[]) ?? []
        // setParticipants solo si cambió algún estado (evita re-render en loop)
        const sig = (arr: MatchParticipantWithUser[]) => arr.map(p => `${p.id}:${p.attendance_status}`).sort().join('|')
        if (sig(fresh) !== sig(participants)) setParticipants(fresh)
      } finally {
        recomputingRef.current = false
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.id, match?.confirm_cutoff_hours, match?.total_slots, participants, attendanceScore, nowTs])

  // When the match fills up (admins), surface team formation and tuck the lists away
  const wasFullRef = useRef(false)
  useEffect(() => {
    if (!match) return
    if (match.created_by !== session?.user.id && !isEventAdmin) return
    const cc = participants.filter(p => p.attendance_status === 'confirmed').length
    const full = match.total_slots > 0 && cc >= match.total_slots
    if (full && !wasFullRef.current) {
      setShowTeamFormation(true)
      setShowPlayers(false)
      setShowInvite(false)
    }
    wasFullRef.current = full
  }, [participants, match, session?.user.id, isEventAdmin])

  async function handleStartMatch() {
    if (!match) return
    await supabase
      .from('matches')
      .update({ status: 'in_progress', started_at: new Date().toISOString() })
      .eq('id', match.id)
    navigate(`/matches/${match.id}/live`)
  }

  async function handleCancel() {
    if (!match) return
    const { data } = await supabase
      .from('matches')
      .update({ status: 'cancelled' })
      .eq('id', match.id)
      .select()
      .single()
    if (data) setMatch(data)
    setCancelling(false)
  }

  async function handleAttendance(participantId: string, status: 'confirmed' | 'declined') {
    if (!match) return
    const participant = participants.find(p => p.id === participantId)

    if (status === 'confirmed') {
      const confirmedCount = participants.filter(p => p.attendance_status === 'confirmed').length
      const newStatus = confirmedCount < match.total_slots ? 'confirmed' : 'waitlist'
      // Bloquear si el partido se solapa con otro donde el usuario ya está confirmado
      if (newStatus === 'confirmed' && participant?.user_id) {
        const conflict = await findConfirmedOverlap(participant.user_id, match)
        if (conflict) {
          setActionError(overlapMessage(conflict))
          return
        }
      }
      setActionError(null)
      setResponding(true)
      await supabase.from('match_participants').update({ attendance_status: newStatus }).eq('id', participantId)
      // Ensure the player has an event_members row when confirmed into an event match.
      // Ojo: no usar upsert acá — pisaría el `role` de un admin y lo degradaría a member.
      if (newStatus === 'confirmed' && match.event_id && participant?.user_id) {
        const { data: existing } = await supabase
          .from('event_members')
          .select('id, status')
          .eq('event_id', match.event_id)
          .eq('user_id', participant.user_id)
          .maybeSingle()
        if (!existing) {
          await supabase.from('event_members').insert(
            { event_id: match.event_id, user_id: participant.user_id, role: 'member', status: 'active' },
          )
        } else if (existing.status !== 'active') {
          await supabase.from('event_members').update({ status: 'active' }).eq('id', existing.id)
        }
      }
    } else {
      setResponding(true)
      const wasConfirmed = participant?.attendance_status === 'confirmed'
      // Cancelar con menos de 12h estando confirmado marca late_cancel: la
      // penalización (-2) se materializa al finalizar el partido (recálculo).
      const matchStart = new Date(`${match.match_date}T${match.start_time}`)
      const hoursUntilMatch = (matchStart.getTime() - Date.now()) / 3600000
      const lateCancel = wasConfirmed && hoursUntilMatch < 12
      await supabase.from('match_participants')
        .update({ attendance_status: 'declined', late_cancel: lateCancel })
        .eq('id', participantId)
    }

    // Re-divide invited/waitlist so the next eligible player can confirm (server-side)
    if (match.event_id) {
      await supabase.rpc('recompute_invitations', { p_match_id: match.id })
    }

    await fetchParticipants()
    setResponding(false)
  }

  async function handleAddGuest() {
    if (!match || !guestName.trim()) return
    setAddingGuest(true)
    const cc = participants.filter(p => p.attendance_status === 'confirmed').length
    const status = cc < match.total_slots ? 'confirmed' : 'waitlist'
    await supabase.from('match_participants').insert({
      match_id: match.id,
      user_id: null,
      guest_name: guestName.trim(),
      role_in_match: 'player',
      attendance_status: status,
    })
    setGuestName('')
    setAddingGuest(false)
    await fetchParticipants()
  }

  async function confirmPendingAction() {
    if (!pendingAction) return
    const { participant, action } = pendingAction
    await handleAttendance(participant.id, action === 'confirm' ? 'confirmed' : 'declined')
    setPendingAction(null)
  }

  async function fetchParticipants() {
    if (!id) return
    const { data } = await supabase
      .from('match_participants')
      .select('*, users(*)')
      .eq('match_id', id)
    setParticipants((data as unknown as MatchParticipantWithUser[]) ?? [])
  }

  async function refetchRatings() {
    if (!id) return
    const { data } = await supabase
      .from('player_ratings')
      .select('rater_id, rated_user_id, rating, created_at')
      .eq('match_id', id)
    const rows = (data ?? []) as RatingRow[]
    setMatchRatings(rows)
    const avgs = averageByPlayer(rows)
    const avg: Record<string, number> = {}
    for (const uid in avgs) avg[uid] = avgs[uid].avg
    setRatings(avg)
    const mine = rows.filter(r => r.rater_id === session?.user.id)
    setMyVotes(mine.length ? Object.fromEntries(mine.map(r => [r.rated_user_id, r.rating])) : null)
  }

  useEffect(() => {
    if (!id) return

    async function load() {
      setLoading(true)
      setError(null)

      const [{ data: matchData, error: matchError }, { data: participantData }] = await Promise.all([
        supabase.from('matches').select('*').eq('id', id!).single(),
        supabase
          .from('match_participants')
          .select('*, users(*)')
          .eq('match_id', id!),
      ])

      if (matchError) {
        setError('Partido no encontrado.')
      } else {
        setMatch(matchData)
        const parts = (participantData as unknown as MatchParticipantWithUser[]) ?? []
        setParticipants(parts)

        // Overall (all-time) average rating per participant — shown as stars in the list
        const partUserIds = parts.map(p => p.user_id).filter((id): id is string => !!id)
        if (partUserIds.length > 0) {
          const { data: prData } = await supabase
            .from('player_ratings')
            .select('rated_user_id, rating')
            .in('rated_user_id', partUserIds)
          const sum: Record<string, number> = {}
          const cnt: Record<string, number> = {}
          for (const r of (prData ?? [])) {
            sum[r.rated_user_id] = (sum[r.rated_user_id] ?? 0) + r.rating
            cnt[r.rated_user_id] = (cnt[r.rated_user_id] ?? 0) + 1
          }
          const avg: Record<string, number> = {}
          for (const uid in sum) avg[uid] = sum[uid] / cnt[uid]
          setPlayerRatings(avg)
        }

        if (matchData?.event_id) {
          const { data: em } = await supabase
            .from('event_members')
            .select('*, users(*)')
            .eq('event_id', matchData.event_id)
            .eq('status', 'active')
          setEventMembers((em as unknown as EventMemberRow[]) ?? [])

          // Load attendance % from previous finished matches of this event
          const { data: prevMatches } = await supabase
            .from('matches')
            .select('id')
            .eq('event_id', matchData.event_id)
            .eq('status', 'finished')
            .neq('id', id!)
          const prevIds = (prevMatches ?? []).map(m => m.id)
          if (prevIds.length > 0) {
            const { data: attData } = await supabase
              .from('match_participants')
              .select('user_id, attendance_status')
              .in('match_id', prevIds)
              .in('attendance_status', ['confirmed', 'absent'])
            const statsMap: Record<string, { played: number; total: number }> = {}
            for (const row of (attData ?? [])) {
              if (!row.user_id) continue
              if (!statsMap[row.user_id]) statsMap[row.user_id] = { played: 0, total: 0 }
              statsMap[row.user_id].total++
              if (row.attendance_status === 'confirmed') statsMap[row.user_id].played++
            }
            const scoreMap: Record<string, number> = {}
            const pjMap: Record<string, number> = {}
            for (const uid in statsMap) {
              scoreMap[uid] = adjustedAttendance(statsMap[uid].played, statsMap[uid].total)
              pjMap[uid] = statsMap[uid].played
            }
            setAttendanceScore(scoreMap)
            setPlayedMap(pjMap)
          }
        }

        if (matchData?.status === 'finished') {
          const { data: goalData } = await supabase.from('goals').select('*').eq('match_id', id!)
          setGoals((goalData ?? []) as Goal[])
          await refetchRatings()
        }

        // Check low attendance: organizer + match today + ≤30 min to go + <80% confirmed
        if (
          matchData &&
          matchData.created_by === session?.user.id &&
          (matchData.status === 'created' || matchData.status === 'full')
        ) {
          const now = new Date()
          const matchStart = new Date(`${matchData.match_date}T${matchData.start_time}`)
          const minutesUntilStart = (matchStart.getTime() - now.getTime()) / 60000
          const confirmedCount = parts.filter(p => p.attendance_status === 'confirmed').length
          const minRequired = matchData.total_slots * 0.8

          if (minutesUntilStart >= 0 && minutesUntilStart <= 30 && confirmedCount < minRequired) {
            setShowLowAttendanceWarning(true)
          }
        }
      }
      setLoading(false)
    }

    load()

    const channel = supabase
      .channel(`match_participants:${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'match_participants', filter: `match_id=eq.${id}` },
        () => { fetchParticipants() },
      )
      .subscribe()

    const ratingsChannel = supabase
      .channel(`player_ratings:${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'player_ratings', filter: `match_id=eq.${id}` },
        () => { refetchRatings() },
      )
      .subscribe()

    return () => { supabase.removeChannel(channel); supabase.removeChannel(ratingsChannel) }
  }, [id])

  function handleSearchChange(value: string) {
    setSearchQuery(value)
    setInviteSuccess(null)
    setSearchError(null)

    if (searchTimeout.current) clearTimeout(searchTimeout.current)

    if (value.trim().length < 2) {
      setSearchResults([])
      return
    }

    searchTimeout.current = setTimeout(async () => {
      setSearching(true)
      const q = value.trim()

      if (match?.event_id && eventMembers.length > 0) {
        // For event matches: search only within event members not yet in this match
        const alreadyIn = new Set(participants.map(p => p.user_id))
        const filtered = eventMembers
          .filter(m => !alreadyIn.has(m.user_id) && m.user_id !== session?.user.id)
          .filter(m => {
            const lq = q.toLowerCase()
            return m.users.username.toLowerCase().includes(lq)
              || m.users.first_name.toLowerCase().includes(lq)
              || m.users.last_name.toLowerCase().includes(lq)
          })
          .map(m => m.users)
        setSearchResults(filtered)
      } else {
        const { data, error: searchErr } = await supabase
          .from('users')
          .select('*')
          .or(`username.ilike.%${q}%,first_name.ilike.%${q}%,last_name.ilike.%${q}%`)
          .neq('id', session?.user.id ?? '')
          .limit(10)
        if (searchErr) setSearchError(searchErr.message)
        setSearchResults(data ?? [])
      }
      setSearching(false)
    }, 300)
  }

  async function handleChangeSlots(newTotal: number) {
    if (!match || newTotal === match.total_slots) return
    setSavingSlots(true)

    const { data: updated } = await supabase
      .from('matches')
      .update({ total_slots: newTotal })
      .eq('id', match.id)
      .select()
      .single()
    if (updated) setMatch(updated)

    // Re-divide invited/waitlist against the new capacity (server-side)
    await supabase.rpc('recompute_invitations', { p_match_id: match.id })

    await fetchParticipants()
    setEditingSlots(false)
    setNewSlots('')
    setSavingSlots(false)
  }

  async function handleInvite(user: UserRow) {
    if (!match) return
    setInviting(user.id)
    setInviteSuccess(null)

    const { error: err } = await supabase.from('match_participants').upsert(
      {
        match_id: match.id,
        user_id: user.id,
        role_in_match: 'player',
        attendance_status: 'invited',
      },
      { onConflict: 'match_id,user_id' },
    )

    if (!err) {
      setInviteSuccess(`@${user.username} invitado`)
      setSearchQuery('')
      setSearchResults([])
      // Refresh participant list
      const { data } = await supabase
        .from('match_participants')
        .select('*, users(*)')
        .eq('match_id', match.id)
      setParticipants((data as unknown as MatchParticipantWithUser[]) ?? [])
    }
    setInviting(null)
  }

  async function handleCopyLink() {
    if (!match?.invite_token) return
    const url = `${window.location.origin}/invite/${match.invite_token}`
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleCopyVeedorLink() {
    if (!match) return
    let token = match.viewer_token
    if (!token) {
      token = crypto.randomUUID()
      const { error: err } = await supabase.from('matches').update({ viewer_token: token }).eq('id', match.id)
      if (err) return
      setMatch({ ...match, viewer_token: token })
    }
    await navigator.clipboard.writeText(`${window.location.origin}/veedor/${token}`)
    setVeedorCopied(true)
    setTimeout(() => setVeedorCopied(false), 2000)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (error || !match) {
    return (
      <div className="min-h-screen bg-gray-950">
        <PageHeader title="Partido" />
        <p className="text-red-400 p-4">{error ?? 'Error al cargar el partido.'}</p>
      </div>
    )
  }

  const isOrganizer = session?.user.id === match.created_by
  const isMatchAdmin = isOrganizer || isEventAdmin
  const confirmed = participants.filter((p) => p.attendance_status === 'confirmed')
  const confirmedCount = confirmed.length
  const participantUserIds = new Set(participants.map((p) => p.user_id))
  const minRequired = Math.ceil(match.total_slots * 0.8)

  // Orden: por grupo de estado y, dentro de cada grupo, por PRIORIDAD de asistencia
  // (lo que define quién juega) desc; desempate: rating desc, PJ desc, nombre.
  const prioFor = (p: MatchParticipantWithUser) => attendanceScore[p.user_id ?? ''] ?? NEUTRAL_ATTENDANCE
  const ratingFor = (p: MatchParticipantWithUser) => playerRatings[p.user_id ?? ''] ?? -1
  const pjFor = (p: MatchParticipantWithUser) => playedMap[p.user_id ?? ''] ?? -1
  const sortedParticipants = [...participants].sort((a, b) => {
    const aOrder = STATUS_DISPLAY_ORDER[a.attendance_status] ?? 99
    const bOrder = STATUS_DISPLAY_ORDER[b.attendance_status] ?? 99
    if (aOrder !== bOrder) return aOrder - bOrder
    if (prioFor(b) !== prioFor(a)) return prioFor(b) - prioFor(a)
    if (ratingFor(b) !== ratingFor(a)) return ratingFor(b) - ratingFor(a)
    if (pjFor(b) !== pjFor(a)) return pjFor(b) - pjFor(a)
    return participantFullName(a).localeCompare(participantFullName(b))
  })

  // Organizers see the full roster; players see only the confirmed list
  const visibleParticipants = isOrganizer
    ? sortedParticipants
    : sortedParticipants.filter(p => p.attendance_status === 'confirmed')

  // Los admins del evento arman equipos igual que el organizador (la RLS ya los
  // habilita vía is_match_admin).
  const canManage = isMatchAdmin && (match.status === 'created' || match.status === 'full')
  const teamsFormed = confirmed.some(p => p.team === 'A' || p.team === 'B')
  // Los equipos mandan sobre la previa apenas están guardados. Se contempla
  // `teamsFormed` además de la marca de confirmación para no pisar los equipos
  // de partidos armados antes de esta feature.
  const teamsLocked = match.teams_confirmed_at != null || teamsFormed

  // Panel de balance para la asignación que se está viendo (previa o guardada).
  const renderBalance = (assign: Assign) => {
    if (!balanced) return null
    const side = (t: 'A' | 'B'): BalancedPlayer[] =>
      confirmed.filter(p => assign[p.id]?.team === t).map(p => balanced.byId[p.id]).filter(Boolean)
    const teamA = side('A'), teamB = side('B')
    if (teamA.length === 0 || teamB.length === 0) return null
    const compFor = (t: 'A' | 'B') => {
      const counts: Record<string, number> = {}
      for (const p of confirmed) {
        if (assign[p.id]?.team !== t) continue
        const pos = p.users?.general_position ?? 'midfielder'
        counts[pos] = (counts[pos] ?? 0) + 1
      }
      return counts
    }
    return (
      <TeamBalancePanel
        summary={teamBalanceSummary(teamA, teamB)}
        teamAName={teamName('A', match.team_a_name, match.team_b_name)}
        teamBName={teamName('B', match.team_a_name, match.team_b_name)}
        composition={{ a: compFor('A'), b: compFor('B') }}
        note={teamsLocked
          ? 'Equipos confirmados por un admin. Calculado con valoración, puntos, goles, resultados y asistencia del evento.'
          : 'Previa: se recalcula sola a medida que confirman jugadores, hasta que un admin la confirme.'}
      />
    )
  }

  // Props comunes de los tres montajes del tablero.
  const boardProps = {
    matchId: match.id,
    confirmed,
    initialFormationA: match.formation_a,
    initialFormationB: match.formation_b,
    initialTeamAName: match.team_a_name,
    initialTeamBName: match.team_b_name,
    locked: teamsLocked,
    preview: balanced?.assign ?? null,
    renderBalance,
  }
  const matchStartMs = new Date(`${match.match_date}T${match.start_time}`).getTime()
  // El partido solo se puede iniciar desde 15 minutos antes de la hora fijada
  const canStart = nowTs >= matchStartMs - 15 * 60 * 1000
  // Cierre de confirmación de invitados (N horas antes del partido)
  const cutoffHours = match.confirm_cutoff_hours ?? 6
  const cutoffMs = matchStartMs - cutoffHours * 3600_000
  const cutoffPassed = nowTs >= cutoffMs
  const cutoffDate = new Date(cutoffMs)

  // Current user's own participation (drives the quick confirm / cancel actions)
  const myParticipant = participants.find(p => p.user_id === session?.user.id)
  const isOpen = match.status === 'created' || match.status === 'full'
  const isFull = confirmedCount >= match.total_slots
  const canRespond = !isOrganizer && !!myParticipant && isOpen
  const myConfirmed = myParticipant?.attendance_status === 'confirmed'
  const myCanConfirm = myParticipant?.attendance_status === 'invited' || myParticipant?.attendance_status === 'declined'

  // Puesto en la lista de espera del usuario actual (por prioridad de asistencia)
  const priorityOf = (uid: string | null | undefined) => attendanceScore[uid ?? ''] ?? NEUTRAL_ATTENDANCE
  const myWaitlistPos = (() => {
    if (myParticipant?.attendance_status !== 'waitlist') return null
    const waitlisted = participants
      .filter(p => p.attendance_status === 'waitlist')
      .sort((a, b) => priorityOf(b.user_id) - priorityOf(a.user_id))
    const idx = waitlisted.findIndex(p => p.id === myParticipant.id)
    return idx >= 0 ? idx + 1 : null
  })()

  // Post-match summary / voting (only relevant when finished)
  const isFinished = match.status === 'finished'
  const confirmedRegistered = rateableParticipants(confirmed)
  const eligible = confirmedRegistered.length

  // Ventana de votación: 24 h desde la finalización. Pasada la ventana la votación
  // cierra y los votos posteriores no cuentan para MVP/puntos.
  const votingCutoffMs = match.finished_at ? new Date(match.finished_at).getTime() + VOTING_WINDOW_HOURS * 3600_000 : null
  const votingOpen = isFinished && (votingCutoffMs == null || nowTs <= votingCutoffMs)
  const ratingsInWindow = votingCutoffMs == null
    ? matchRatings
    : matchRatings.filter(r => !r.created_at || new Date(r.created_at).getTime() <= votingCutoffMs)

  const revealed = ratingsRevealed(ratingsInWindow, eligible)
  const avgByPlayer = averageByPlayer(ratingsInWindow)
  const mvps = revealed ? computeMvps(ratingsInWindow, confirmed) : []
  const scorers = topScorers(goals, participants)
  const finalA = goals.filter(g => g.team === 'A').length
  const finalB = goals.filter(g => g.team === 'B').length
  const iAmEligibleVoter = confirmedRegistered.some(p => p.user_id === session?.user.id)
  const rateableForMe = confirmedRegistered.filter(p => p.user_id !== session?.user.id)
  const iHaveVoted = myVotes != null
  const votedCount = votersCount(ratingsInWindow)

  // Goleador(es) destacados: todos los que igualan el máximo de goles
  const maxGoals = scorers[0]?.count ?? 0
  const topScorerLines = scorers.filter(s => s.count === maxGoals && s.count > 0)

  // Desglose de puntos por jugador. El +1 de MVP solo si votó >50% (= revealed),
  // contando votos dentro de la ventana — igual que el SQL.
  const pointsMvpIds = new Set(revealed ? computeMvps(ratingsInWindow, confirmed).map(m => m.participant.user_id) : [])
  const pointsTopScorers = topScorerUserIds(goals)
  const pointsRows = participants
    .filter(p => p.user_id && !p.data_removed)
    .map(p => ({
      p,
      bd: matchPointsBreakdown({
        attendanceStatus: p.attendance_status,
        team: p.team,
        winningTeam: match.winning_team,
        lateCancel: p.late_cancel,
        isMvp: !!p.user_id && pointsMvpIds.has(p.user_id),
        isTopScorer: !!p.user_id && pointsTopScorers.has(p.user_id),
      }),
    }))
    .filter(r => r.p.attendance_status === 'confirmed' || r.bd.total !== 0)
    .sort((a, b) => b.bd.total - a.bd.total)

  // Mejores por equipo (cuando revealed)
  const toEntry = (p: MatchParticipantWithUser): TeamRatingEntry => ({
    id: p.id,
    name: participantShortName(p),
    photo: participantPhoto(p),
    initials: participantInitials(p),
    avg: avgByPlayer[p.user_id!].avg,
  })
  const teamARatings: TeamRatingEntry[] = revealed
    ? confirmedRegistered.filter(p => p.team === 'A' && avgByPlayer[p.user_id!]).map(toEntry).sort((a, b) => b.avg - a.avg)
    : []
  const teamBRatings: TeamRatingEntry[] = revealed
    ? confirmedRegistered.filter(p => p.team === 'B' && avgByPlayer[p.user_id!]).map(toEntry).sort((a, b) => b.avg - a.avg)
    : []

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader
        title="Detalle del partido"
        rightAction={canManage ? (
          <button
            onClick={() => navigate(`/matches/${match.id}/edit`)}
            className="text-gray-400 hover:text-white transition-colors p-1"
            title="Editar partido"
          >
            <Settings size={20} />
          </button>
        ) : undefined}
      />

      {/* Header: foto del equipo ganador (banner) — solo partido finalizado */}
      {isFinished && (
        <WinnerPhoto
          matchId={match.id}
          photoUrl={match.winner_photo_url}
          photoPos={match.winner_photo_pos}
          winnerLabel={
            match.winning_team === 'draw' ? 'Empate'
            : match.winning_team === 'A' ? `Ganó ${teamName('A', match.team_a_name, match.team_b_name)}`
            : match.winning_team === 'B' ? `Ganó ${teamName('B', match.team_a_name, match.team_b_name)}`
            : 'Equipo ganador'
          }
          canUpload={!match.winner_photo_url && (isMatchAdmin || myParticipant?.attendance_status === 'confirmed')}
          isAdmin={isMatchAdmin}
          onChange={(patch) => setMatch({ ...match, ...patch })}
        />
      )}

      <div className="px-4 py-6 space-y-6">
        {/* Low attendance warning modal — se oculta solo al alcanzar el mínimo */}
        {showLowAttendanceWarning && isOrganizer && confirmedCount < minRequired && (
          <div className="bg-yellow-500/10 border border-yellow-500/25 rounded-2xl p-4 space-y-3">
            <p className="text-yellow-300 text-sm font-semibold">Pocos jugadores confirmados</p>
            <p className="text-gray-300 text-sm">
              Faltan menos de 30 minutos y solo hay {confirmedCount} de {match.total_slots} confirmados
              (mínimo recomendado: {minRequired}). ¿Qué hacés?
            </p>
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  await supabase.from('matches').update({ status: 'cancelled' }).eq('id', match.id)
                  const { data } = await supabase.from('matches').select('*').eq('id', match.id).single()
                  if (data) setMatch(data)
                  setShowLowAttendanceWarning(false)
                }}
                className="flex-1 bg-red-500/20 hover:bg-red-500/30 text-red-400 text-sm font-semibold rounded-xl py-2.5 transition-colors"
              >
                Cancelar partido
              </button>
              <button
                onClick={() => setShowLowAttendanceWarning(false)}
                className="flex-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 text-sm font-semibold rounded-xl py-2.5 transition-colors"
              >
                Jugar igual
              </button>
            </div>
          </div>
        )}

        {/* Status badge */}
        <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${STATUS_COLOR[match.status]}`}>
          {STATUS_LABEL[match.status]}
        </span>

        {/* Match info (solo cuando NO está finalizado; finalizado lo muestra al pie) */}
        {!isFinished && (
        <div className="bg-gray-900 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-gray-300">
            <span className="text-lg">📅</span>
            <span className="capitalize">{formatMatchDate(match.match_date)}</span>
          </div>
          <div className="flex items-center gap-2 text-gray-300">
            <span className="text-lg">🕐</span>
            <span>{formatTime(match.start_time)} · {match.estimated_duration_minutes} min</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-lg mt-0.5">📍</span>
            <div>
              <p className="text-gray-300 font-medium">
                {match.location_name ?? match.location_address}
              </p>
              {match.location_name && match.location_address && (
                <p className="text-gray-500 text-sm mt-0.5">{match.location_address}</p>
              )}
              {(match.location_name || match.location_address) && (
                <a
                  href={
                    match.location_lat && match.location_lng
                      ? `https://maps.google.com/?q=${match.location_lat},${match.location_lng}`
                      : `https://maps.google.com/?q=${encodeURIComponent(match.location_address ?? match.location_name ?? '')}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 text-sm mt-1.5 transition-colors"
                >
                  <MapPin size={13} /> Cómo llegar
                </a>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-gray-300">
              <span className="text-lg">👥</span>
              <span>{confirmedCount} / {match.total_slots} confirmados</span>
            </div>
            {isOrganizer && (match.status === 'created' || match.status === 'full') && (
              editingSlots ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={newSlots}
                    onChange={e => setNewSlots(e.target.value === '' ? '' : Number(e.target.value))}
                    min={2}
                    max={50}
                    step={2}
                    className="w-16 bg-gray-800 border border-gray-700 rounded-lg px-2 py-1 text-white text-sm text-center focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    onClick={() => typeof newSlots === 'number' && handleChangeSlots(newSlots)}
                    disabled={
                      savingSlots ||
                      typeof newSlots !== 'number' ||
                      newSlots % 2 !== 0 ||
                      newSlots < 2 ||
                      newSlots < confirmedCount ||
                      newSlots === match.total_slots
                    }
                    className="text-xs text-emerald-400 hover:text-emerald-300 disabled:opacity-40 transition-colors font-medium"
                  >
                    {savingSlots ? '...' : 'OK'}
                  </button>
                  <button
                    onClick={() => { setEditingSlots(false); setNewSlots('') }}
                    className="text-xs text-gray-500 hover:text-gray-400 transition-colors"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => { setEditingSlots(true); setNewSlots(match.total_slots) }}
                  className="text-xs text-gray-500 hover:text-emerald-400 transition-colors"
                >
                  Modificar cupos
                </button>
              )
            )}
          </div>
        </div>
        )}

        {/* Resumen del partido — solo cuando está finalizado */}
        {isFinished && (
          <div className="space-y-4">
            {/* Resultado final — ganador resaltado (el "ganó X" ya está en el banner) */}
            <div className="bg-gradient-to-b from-gray-900 to-gray-900/50 border border-white/5 rounded-2xl p-4">
              <div className="flex items-center justify-center gap-3">
                <span className={`flex-1 text-right text-sm font-bold truncate ${match.winning_team === 'A' ? 'text-yellow-300' : 'text-gray-400'}`}>{teamName('A', match.team_a_name, match.team_b_name)}</span>
                <span className="text-white text-4xl font-extrabold tabular-nums">{finalA}<span className="text-gray-600 mx-1.5">-</span>{finalB}</span>
                <span className={`flex-1 text-left text-sm font-bold truncate ${match.winning_team === 'B' ? 'text-yellow-300' : 'text-gray-400'}`}>{teamName('B', match.team_a_name, match.team_b_name)}</span>
              </div>
            </div>

            {/* Destacados: Goleador(es) + MVP(s) — todos los empatados, cards de igual alto */}
            {(topScorerLines.length > 0 || mvps.length > 0 || eligible > 0) && (
              <div className="grid grid-cols-2 gap-3">
                {/* Goleador(es) del partido */}
                {topScorerLines.length > 0 && (
                  <div className="bg-gradient-to-br from-orange-500/20 to-amber-600/10 border border-orange-500/40 rounded-xl p-3 flex flex-col">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-orange-300 text-center mb-2">
                      ⚽ {topScorerLines.length > 1 ? 'Goleadores' : 'Goleador'}
                    </span>
                    <div className="flex-1 flex flex-col justify-around gap-3">
                      {topScorerLines.map(s => (
                        <div key={s.key} className="flex flex-col items-center text-center gap-1.5">
                          <div className="w-16 h-16 rounded-full overflow-hidden bg-gray-800 flex items-center justify-center border-2 border-orange-500/60">
                            {s.participant && participantPhoto(s.participant)
                              ? <img src={participantPhoto(s.participant)!} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                              : <span className="text-white text-base font-bold">{s.participant ? participantInitials(s.participant) : '⚽'}</span>}
                          </div>
                          <p className="text-white text-base font-bold leading-tight">{s.name}</p>
                          <p className="text-orange-300 text-sm font-semibold">{s.count} {s.count === 1 ? 'gol' : 'goles'}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {/* MVP(s) (solo si revealed) */}
                {mvps.length > 0 ? (
                  <div className="bg-gradient-to-br from-violet-500/20 to-purple-700/10 border border-violet-500/40 rounded-xl p-3 flex flex-col">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-violet-300 text-center mb-2">
                      ⭐ {mvps.length > 1 ? 'MVPs' : 'MVP'}
                    </span>
                    <div className="flex-1 flex flex-col justify-around gap-3">
                      {mvps.map(m => (
                        <div key={m.participant.id} className="flex flex-col items-center text-center gap-1.5">
                          <div className="w-16 h-16 rounded-full overflow-hidden bg-gray-800 flex items-center justify-center border-2 border-violet-500/60">
                            {participantPhoto(m.participant)
                              ? <img src={participantPhoto(m.participant)!} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                              : <span className="text-white text-base font-bold">{participantInitials(m.participant)}</span>}
                          </div>
                          <p className="text-white text-base font-bold leading-tight">{participantFullName(m.participant)}</p>
                          <p className="text-violet-300 text-sm font-semibold">{m.avg.toFixed(1)} ★ · {m.count} voto{m.count !== 1 ? 's' : ''}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (eligible > 0 && (
                  <div className="bg-gray-900 border border-white/5 rounded-xl p-3 flex flex-col items-center justify-center text-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">⭐ MVP</span>
                    <p className="text-gray-400 text-xs leading-snug">Se revela cuando vote más del 50% ({votedCount}/{eligible}).</p>
                  </div>
                ))}
              </div>
            )}

            {/* Goleadores — Local a la izquierda, Visitante a la derecha */}
            {scorers.length > 0 && (
              <div className="bg-gray-900 rounded-xl p-4">
                <p className="text-gray-500 text-xs font-medium mb-2">Goleadores</p>
                <div className="grid grid-cols-2 gap-x-3">
                  <div className="space-y-1.5">
                    <p className="text-blue-400 text-[11px] font-semibold mb-1 truncate">{teamName('A', match.team_a_name, match.team_b_name)}</p>
                    {scorers.filter(s => s.team === 'A').map(s => (
                      <div key={s.key} className="text-sm">
                        <span className="text-white">⚽ {s.name}</span>
                        {s.minutes.length > 0 && (
                          <span className="text-gray-500 text-xs"> {s.minutes.map(m => `${m}'`).join(', ')}</span>
                        )}
                        {s.count > 1 && <span className="text-gray-400 text-xs"> ×{s.count}</span>}
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5 text-right">
                    <p className="text-orange-400 text-[11px] font-semibold mb-1 truncate">{teamName('B', match.team_a_name, match.team_b_name)}</p>
                    {scorers.filter(s => s.team === 'B').map(s => (
                      <div key={s.key} className="text-sm">
                        {s.count > 1 && <span className="text-gray-400 text-xs">×{s.count} </span>}
                        {s.minutes.length > 0 && (
                          <span className="text-gray-500 text-xs">{s.minutes.map(m => `${m}'`).join(', ')} </span>
                        )}
                        <span className="text-white">{s.name} ⚽</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Gráficos */}
            {goals.length > 0 && (
              <div className="bg-gray-900 rounded-xl p-4 space-y-4">
                <GoalTimeline goals={goals} totalMin={match.estimated_duration_minutes} teamAName={teamName('A', match.team_a_name, match.team_b_name)} teamBName={teamName('B', match.team_a_name, match.team_b_name)} />
                <ScoreEvolution goals={goals} totalMin={match.estimated_duration_minutes} teamAName={teamName('A', match.team_a_name, match.team_b_name)} teamBName={teamName('B', match.team_a_name, match.team_b_name)} />
              </div>
            )}

            {/* Tabla de puntos del partido */}
            {pointsRows.length > 0 && (
              <div className="bg-gray-900 rounded-xl overflow-hidden">
                <div className="flex items-center gap-1.5 px-4 pt-3 pb-1">
                  <h3 className="text-white font-semibold text-sm">Puntos del partido</h3>
                  <PointsInfoButton />
                </div>
                <div className="grid grid-cols-[1fr_auto_auto_auto_auto_auto_auto_auto] gap-x-2 px-3 py-2 border-b border-gray-800">
                  <span className="text-gray-500 text-[10px] font-medium">Jugador</span>
                  <span className="text-gray-500 text-[10px] font-medium text-right w-7">PTS</span>
                  <span className="text-gray-500 text-[10px] font-medium text-right w-6">ASI</span>
                  <span className="text-gray-500 text-[10px] font-medium text-right w-5">G</span>
                  <span className="text-gray-500 text-[10px] font-medium text-right w-5">E</span>
                  <span className="text-gray-500 text-[10px] font-medium text-right w-5">P</span>
                  <span className="text-gray-500 text-[10px] font-medium text-right w-6">GOL</span>
                  <span className="text-gray-500 text-[10px] font-medium text-right w-7">MVP</span>
                </div>
                {pointsRows.map(({ p, bd }) => {
                  const outcome = p.attendance_status === 'confirmed' && match.winning_team && p.team
                    ? (match.winning_team === 'draw' ? 'E' : match.winning_team === p.team ? 'G' : 'P')
                    : null
                  return (
                    <div key={p.id} className="grid grid-cols-[1fr_auto_auto_auto_auto_auto_auto_auto] gap-x-2 px-3 py-2.5 border-b border-gray-800/40 last:border-0 items-center">
                      <span className="text-white text-xs font-medium truncate">{participantFullName(p)}</span>
                      <span className="text-emerald-400 text-xs font-bold text-right w-7">{bd.total > 0 ? `+${bd.total}` : bd.total}</span>
                      <span className="text-gray-300 text-xs text-right w-6">{bd.asist || (bd.penal ? bd.penal : '—')}</span>
                      <span className="text-gray-300 text-xs text-right w-5">{outcome === 'G' ? bd.resultado : '—'}</span>
                      <span className="text-gray-300 text-xs text-right w-5">{outcome === 'E' ? bd.resultado : '—'}</span>
                      <span className="text-gray-300 text-xs text-right w-5">{outcome === 'P' ? bd.resultado : '—'}</span>
                      <span className="text-gray-300 text-xs text-right w-6">{bd.goleador || '—'}</span>
                      <span className="text-gray-300 text-xs text-right w-7">{bd.mvp || '—'}</span>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Mejores de cada equipo (gated por 50%) */}
            {eligible > 0 && (
              revealed ? (
                <div className="bg-gray-900 rounded-xl p-4">
                  <TeamRatings
                    teamAName={teamName('A', match.team_a_name, match.team_b_name)}
                    teamBName={teamName('B', match.team_a_name, match.team_b_name)}
                    teamA={teamARatings}
                    teamB={teamBRatings}
                  />
                </div>
              ) : (
                <div className="bg-gray-900 rounded-xl p-4 text-center">
                  <p className="text-gray-300 text-sm">Las valoraciones se mostrarán cuando vote más del 50% de los jugadores.</p>
                  <p className="text-gray-500 text-xs mt-1">Votaron {votedCount} de {eligible}.</p>
                </div>
              )
            )}

            {/* CTA de votación — solo mientras la votación está abierta (24 h) */}
            {iAmEligibleVoter && votingOpen && (
              iHaveVoted ? (
                <button
                  onClick={() => setShowVoting(true)}
                  className="w-full text-emerald-400 hover:text-emerald-300 text-sm font-medium py-2 transition-colors"
                >
                  Editar mis votos
                </button>
              ) : (
                <button
                  onClick={() => setShowVoting(true)}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-white font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-emerald-500/20"
                >
                  Valorar jugadores
                </button>
              )
            )}

            {/* Votación cerrada (pasaron 24 h) */}
            {iAmEligibleVoter && !votingOpen && (
              <div className="bg-gray-900 border border-white/5 rounded-xl p-3 text-center">
                {iHaveVoted ? (
                  <p className="text-gray-400 text-sm">La votación cerró.</p>
                ) : (
                  <p className="text-gray-300 text-sm">La votación cerró. No llegaste a votar este partido.</p>
                )}
              </div>
            )}
          </div>
        )}

        {actionError && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3">
            <p className="text-red-300 text-sm">{actionError}</p>
          </div>
        )}

        {/* Quick confirm / reject — invited player, prominent action right under the detail */}
        {canRespond && myCanConfirm && (
          <div className="space-y-2">
            <button
              onClick={() => handleAttendance(myParticipant!.id, 'confirmed')}
              disabled={responding}
              className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-emerald-500/20"
            >
              {responding ? 'Confirmando...' : 'Confirmar asistencia'}
            </button>
            {myParticipant?.attendance_status === 'invited' && (
              <button
                onClick={() => handleAttendance(myParticipant!.id, 'declined')}
                disabled={responding}
                className="w-full border border-gray-700 hover:border-red-500 text-gray-400 hover:text-red-400 disabled:opacity-50 text-sm rounded-xl py-2.5 transition-colors"
              >
                No voy
              </button>
            )}
          </div>
        )}

        {/* Match-time prompt — solo aparece desde 15 min antes de la hora fijada */}
        {canManage && canStart && (
          <div className="bg-blue-500/10 border border-blue-500/30 rounded-2xl p-4 space-y-3">
            <p className="text-blue-300 text-sm font-semibold">Es la hora del partido</p>
            <p className="text-gray-300 text-sm">¿Ya empezó? Iniciá el partido para registrar los goles en vivo.</p>
            <button
              onClick={handleStartMatch}
              disabled={confirmedCount < 2}
              className="w-full bg-blue-500 hover:bg-blue-600 disabled:opacity-50 text-white font-semibold rounded-xl py-2.5 transition-colors"
            >
              Iniciar partido
            </button>
          </div>
        )}

        {/* La previa — datos del evento (solo partido de evento, no finalizado, con confirmados) */}
        {!isFinished && match.event_id && insights && confirmedCount > 0 && (() => {
          const userById = (uid: string) => participants.find(p => p.user_id === uid)
          // Posiciones del plantel confirmado registrado
          const posCounts: Record<string, number> = { goalkeeper: 0, defender: 0, midfielder: 0, forward: 0 }
          for (const p of confirmed) {
            const pos = p.users?.general_position
            if (pos && pos in posCounts) posCounts[pos]++
          }
          const teamsFormedNow = confirmed.some(p => p.team === 'A' || p.team === 'B')
          // Balance por equipo
          const teamA = confirmed.filter(p => p.team === 'A' && p.user_id)
          const teamB = confirmed.filter(p => p.team === 'B' && p.user_id)
          const avgFor = (rows: typeof teamA) => {
            const vs = rows.map(p => insights.ratingAvgByUser[p.user_id!]).filter(v => v != null)
            return vs.length > 0 ? vs.reduce((s, v) => s + v, 0) / vs.length : null
          }
          const ptsFor = (rows: typeof teamA) =>
            rows.reduce((s, p) => s + (insights.eventPointsByUser[p.user_id!] ?? 0), 0)
          const avgA = avgFor(teamA), avgB = avgFor(teamB)
          const ptsA = ptsFor(teamA), ptsB = ptsFor(teamB)
          const TOP_N = 3
          const topScorers = insights.scorers.slice(0, TOP_N)
          const topFiguras = insights.figuras.slice(0, TOP_N)
          const nameA = teamName('A', match.team_a_name, match.team_b_name)
          const nameB = teamName('B', match.team_a_name, match.team_b_name)

          // Cara a cara: el mejor de cada equipo (si están formados) o el top-2 de la
          // tabla (puntos desc, rating desc, PJ desc) mientras no haya equipos.
          const ptsOf = (uid: string) => insights.eventPointsByUser[uid] ?? 0
          const ratingOfU = (uid: string) => insights.ratingAvgByUser[uid] ?? null
          const goalsOf = (uid: string) => insights.scorers.find(s => s.user_id === uid)?.goals ?? 0
          const confirmedRanked = confirmed.filter(p => p.user_id).sort((a, b) => {
            if (ptsOf(b.user_id!) !== ptsOf(a.user_id!)) return ptsOf(b.user_id!) - ptsOf(a.user_id!)
            const ra = ratingOfU(a.user_id!) ?? -1, rb = ratingOfU(b.user_id!) ?? -1
            if (rb !== ra) return rb - ra
            return (playedMap[b.user_id!] ?? 0) - (playedMap[a.user_id!] ?? 0)
          })
          let duelA: MatchParticipantWithUser | undefined
          let duelB: MatchParticipantWithUser | undefined
          if (teamsFormedNow) {
            duelA = confirmedRanked.find(p => p.team === 'A')
            duelB = confirmedRanked.find(p => p.team === 'B')
          } else if (confirmedRanked.length >= 2) {
            duelA = confirmedRanked[0]
            duelB = confirmedRanked[1]
          }

          return (
            <div className="bg-gray-900 rounded-xl p-4 space-y-4">
              <h3 className="text-white font-semibold text-sm">🔎 La previa</h3>

              {/* Expectativa + composición */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white/4 border border-white/8 rounded-xl p-3">
                  <p className="text-gray-500 text-[10px] uppercase tracking-wide font-semibold">Expectativa de goles</p>
                  {insights.avgGoalsPerMatch != null && insights.totalFinishedMatches >= 3 ? (
                    <>
                      <p className="text-white text-2xl font-bold mt-1">{insights.avgGoalsPerMatch.toFixed(1)}</p>
                      <p className="text-gray-500 text-[11px]">goles por partido ({insights.totalFinishedMatches})</p>
                    </>
                  ) : (
                    <p className="text-gray-400 text-xs mt-1">Pocos datos aún.</p>
                  )}
                </div>
                <div className="bg-white/4 border border-white/8 rounded-xl p-3">
                  <p className="text-gray-500 text-[10px] uppercase tracking-wide font-semibold">Composición</p>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                    <span className="bg-yellow-500/15 text-yellow-300 px-1.5 py-0.5 rounded">ARQ {posCounts.goalkeeper}</span>
                    <span className="bg-blue-500/15 text-blue-300 px-1.5 py-0.5 rounded">DEF {posCounts.defender}</span>
                    <span className="bg-emerald-500/15 text-emerald-300 px-1.5 py-0.5 rounded">MED {posCounts.midfielder}</span>
                    <span className="bg-red-500/15 text-red-300 px-1.5 py-0.5 rounded">DEL {posCounts.forward}</span>
                  </div>
                  {posCounts.goalkeeper === 0 && (
                    <p className="text-red-400 text-[11px] mt-1.5">Sin arqueros confirmados.</p>
                  )}
                </div>
              </div>

              {/* Top goleadores y figuras */}
              {(topScorers.length > 0 || topFiguras.length > 0) && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-gradient-to-br from-orange-500/15 to-amber-600/5 border border-orange-500/30 rounded-xl p-3">
                    <p className="text-orange-300 text-[10px] uppercase tracking-wide font-semibold mb-2">⚽ Goleadores</p>
                    {topScorers.length > 0 ? (
                      <ul className="space-y-1.5">
                        {topScorers.map(s => {
                          const p = userById(s.user_id)
                          return (
                            <li key={s.user_id} className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-white truncate">{p ? participantShortName(p) : '—'}</span>
                              <span className="text-orange-300 font-semibold shrink-0">{s.goals}</span>
                            </li>
                          )
                        })}
                      </ul>
                    ) : <p className="text-gray-500 text-xs">Sin datos.</p>}
                  </div>
                  <div className="bg-gradient-to-br from-violet-500/15 to-purple-700/5 border border-violet-500/30 rounded-xl p-3">
                    <p className="text-violet-300 text-[10px] uppercase tracking-wide font-semibold mb-2">⭐ Figuras</p>
                    {topFiguras.length > 0 ? (
                      <ul className="space-y-1.5">
                        {topFiguras.map(f => {
                          const p = userById(f.user_id)
                          return (
                            <li key={f.user_id} className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-white truncate">{p ? participantShortName(p) : '—'}</span>
                              <span className="text-violet-300 font-semibold shrink-0">{f.avg.toFixed(1)}</span>
                            </li>
                          )
                        })}
                      </ul>
                    ) : <p className="text-gray-500 text-xs">Necesita más votos.</p>}
                  </div>
                </div>
              )}

              {/* Cara a cara: mejor de cada equipo (o top-2 de la tabla) */}
              {duelA && duelB && duelA.user_id && duelB.user_id && (() => {
                const aId = duelA.user_id, bId = duelB.user_id
                const rows: { label: string; a: number; b: number; fmt: (n: number) => string }[] = [
                  { label: 'Rating', a: ratingOfU(aId) ?? 0, b: ratingOfU(bId) ?? 0, fmt: n => (n > 0 ? n.toFixed(1) : '—') },
                  { label: 'Goles', a: goalsOf(aId), b: goalsOf(bId), fmt: n => `${n}` },
                  { label: 'Puntos', a: ptsOf(aId), b: ptsOf(bId), fmt: n => `${n}` },
                ]
                return (
                  <div className="bg-white/4 border border-white/8 rounded-xl p-3">
                    <p className="text-gray-500 text-[10px] uppercase tracking-wide font-semibold mb-2">
                      Cara a cara · {teamsFormedNow ? 'mejor de cada equipo' : 'top 2 del evento (cambia al armar los equipos)'}
                    </p>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      {[duelA, duelB].map((pl, i) => (
                        <div key={i} className={`flex flex-col items-center gap-1 text-center min-w-0 flex-1 ${i === 1 ? 'order-3' : ''}`}>
                          <div className="w-12 h-12 rounded-full overflow-hidden bg-gray-800 flex items-center justify-center border border-white/15">
                            {participantPhoto(pl!)
                              ? <img src={participantPhoto(pl!)!} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                              : <span className="text-white text-xs font-bold">{participantInitials(pl!)}</span>}
                          </div>
                          <span className="text-white text-xs font-semibold truncate max-w-full">{participantShortName(pl!)}</span>
                        </div>
                      ))}
                      <span className="order-2 text-gray-500 text-lg shrink-0">⚔</span>
                    </div>
                    <div className="space-y-1">
                      {rows.map(r => (
                        <div key={r.label} className="grid grid-cols-3 items-center text-xs">
                          <span className={`text-left font-semibold ${r.a >= r.b ? 'text-emerald-400' : 'text-gray-400'}`}>{r.fmt(r.a)}</span>
                          <span className="text-center text-gray-500 text-[10px] uppercase">{r.label}</span>
                          <span className={`text-right font-semibold ${r.b >= r.a ? 'text-emerald-400' : 'text-gray-400'}`}>{r.fmt(r.b)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}

              {/* Balance simple: solo si el evento no llega al umbral del armado
                  equilibrado (si llega, manda el TeamBalancePanel de la cancha). */}
              {teamsFormedNow && !balanced && (
                <div className="bg-white/4 border border-white/8 rounded-xl p-3">
                  <p className="text-gray-500 text-[10px] uppercase tracking-wide font-semibold mb-2">Balance de equipos</p>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-blue-300 font-semibold truncate">{nameA}</p>
                      <p className="text-gray-300">⭐ {avgA != null ? avgA.toFixed(1) : '—'} · <span className="text-emerald-400 font-semibold">{ptsA}</span> pts</p>
                    </div>
                    <div className="text-right">
                      <p className="text-orange-300 font-semibold truncate">{nameB}</p>
                      <p className="text-gray-300"><span className="text-emerald-400 font-semibold">{ptsB}</span> pts · ⭐ {avgB != null ? avgB.toFixed(1) : '—'}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })()}

        {/* Team formation — below the general detail */}
        {canManage && confirmedCount >= 2 && (
          <div className="bg-gray-900 rounded-xl p-4 space-y-4">
            <button
              onClick={() => setShowTeamFormation(v => !v)}
              className="w-full flex items-center justify-between"
            >
              <h3 className="text-white font-semibold">Formar equipos</h3>
              {showTeamFormation
                ? <ChevronUp size={18} className="text-gray-400" />
                : <ChevronDown size={18} className="text-gray-400" />}
            </button>

            {showTeamFormation && (
              <FormationBoard
                key={`fb-edit-${confirmedCount}`}
                {...boardProps}
                canEdit
                onSaved={() => fetchParticipants()}
              />
            )}
          </div>
        )}

        {/* Read-only formation for admins once the match is locked (in progress / finished) */}
        {isMatchAdmin && !canManage && teamsFormed && (
          <div className="bg-gray-900 rounded-xl p-4 space-y-4">
            <button
              onClick={() => setShowTeamFormation(v => !v)}
              className="w-full flex items-center justify-between"
            >
              <h3 className="text-white font-semibold">Equipos</h3>
              {showTeamFormation
                ? <ChevronUp size={18} className="text-gray-400" />
                : <ChevronDown size={18} className="text-gray-400" />}
            </button>

            {showTeamFormation && (
              <FormationBoard
                key={`fb-view-${confirmedCount}`}
                {...boardProps}
                canEdit={false}
                onSaved={() => {}}
              />
            )}
          </div>
        )}

        {/* Banner de estado del usuario (partido abierto) */}
        {isOpen && myParticipant && !isOrganizer && (
          <div className={`rounded-xl p-3 border text-sm flex items-start gap-2 ${
            myConfirmed ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
            : myParticipant.attendance_status === 'invited' ? 'bg-yellow-500/10 border-yellow-500/30 text-yellow-200'
            : myParticipant.attendance_status === 'waitlist' ? 'bg-orange-500/10 border-orange-500/30 text-orange-200'
            : 'bg-gray-800/60 border-white/10 text-gray-300'
          }`}>
            <span>
              {myConfirmed && 'Estás confirmado. Jugás este partido.'}
              {myParticipant.attendance_status === 'invited' && (
                cutoffPassed
                  ? 'Estás invitado. Cerró el plazo de confirmación: confirmá cuanto antes o liberás tu lugar.'
                  : `Estás invitado. Confirmá antes de las ${formatTime(`${cutoffDate.getHours()}:${cutoffDate.getMinutes()}`)} del ${formatMatchDate(cutoffDate.toISOString().slice(0, 10))} (hasta ${cutoffHours} h antes) o liberás tu lugar.`
              )}
              {myParticipant.attendance_status === 'waitlist' && (
                <>
                  {myWaitlistPos != null
                    ? `Estás en lista de espera (puesto ${myWaitlistPos}). Entrás si se liberan ${myWaitlistPos} lugar${myWaitlistPos > 1 ? 'es' : ''}: apenas se libera un cupo, sube el de mayor prioridad. `
                    : 'Estás en lista de espera. Entrás si se libera un cupo. '}
                  {!cutoffPassed && `Los invitados confirman hasta ${cutoffHours} h antes; si no, entrás por prioridad.`}
                </>
              )}
              {myParticipant.attendance_status === 'declined' && 'Cancelaste tu asistencia a este partido.'}
            </span>
          </div>
        )}

        {/* Los confirmados ven la cancha: la previa equilibrada mientras no esté
            confirmada, y los equipos definitivos después. Invitados y lista de
            espera siguen viendo la lista de jugadores. */}
        {!isMatchAdmin && (teamsFormed || (myConfirmed && balanced)) ? (
          <div>
            <h2 className="text-white font-semibold mb-3">
              {teamsLocked || teamsFormed ? 'Equipos' : 'Equipos (previa)'}
            </h2>
            <FormationBoard
              key={`fb-view-${confirmedCount}`}
              {...boardProps}
              canEdit={false}
              onSaved={() => {}}
            />
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-white font-semibold">Jugadores ({visibleParticipants.length})</h2>
                {isOpen && match.event_id && <AttendanceInfoButton cutoffHours={cutoffHours} />}
              </div>
              <button onClick={() => setShowPlayers(v => !v)} className="text-gray-400">
                {showPlayers ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
            </div>

            {showPlayers && (visibleParticipants.length === 0 ? (
              <p className="text-gray-500 text-sm">Aún no hay jugadores invitados.</p>
            ) : (
              <div className="space-y-2">
                {visibleParticipants.map((p) => (
                  <div
                    key={p.id}
                    className="bg-gray-900 rounded-xl px-4 py-3 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-white font-medium">
                        {participantFullName(p)}
                      </p>
                      <p className="text-gray-500 text-sm">
                        {p.users ? (
                          p.data_removed ? (
                            <span className="text-gray-500 italic">Datos eliminados por el jugador</span>
                          ) : (
                            <>
                              @{p.users.username} · {formatPosition(p.users.general_position)}
                              {isOpen && match.event_id && p.user_id && (
                                <span className="ml-1.5 text-gray-400">· Prioridad {priorityOf(p.user_id).toFixed(2)}</span>
                              )}
                            </>
                          )
                        ) : (
                          <span className="text-gray-500">Invitado</span>
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      {!isOrganizer ? (
                        <span className="text-yellow-400 text-sm font-medium">
                          {playerRatings[p.user_id ?? ''] != null ? `${playerRatings[p.user_id ?? ''].toFixed(1)} ★` : '—'}
                        </span>
                      ) : (
                        <div className="flex items-center gap-2 justify-end">
                          <div className="text-right">
                            <span className={`text-sm font-medium ${ATTENDANCE_COLOR[p.attendance_status]}`}>
                              {ATTENDANCE_LABEL[p.attendance_status]}
                            </span>
                            {revealed && ratings[p.user_id ?? ''] != null && (
                              <p className="text-yellow-400 text-xs mt-0.5">{ratings[p.user_id ?? ''].toFixed(1)} ★</p>
                            )}
                            {p.team && (
                              <p className="text-gray-500 text-xs mt-0.5">{teamName(p.team, match.team_a_name, match.team_b_name)}</p>
                            )}
                          </div>
                          {isOpen && (
                            p.attendance_status === 'confirmed' ? (
                              <button
                                onClick={() => setPendingAction({ participant: p, action: 'cancel' })}
                                disabled={responding}
                                title="Cancelar jugador"
                                className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full bg-red-500/15 text-red-400 hover:bg-red-500/25 disabled:opacity-40 transition-colors"
                              >
                                <X size={16} />
                              </button>
                            ) : !isFull ? (
                              <button
                                onClick={() => setPendingAction({ participant: p, action: 'confirm' })}
                                disabled={responding}
                                title="Confirmar jugador"
                                className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-40 transition-colors"
                              >
                                <Check size={16} />
                              </button>
                            ) : null
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* Compartir modo veedor — organizer, partido no finalizado */}
        {isOrganizer && match.status !== 'finished' && match.status !== 'cancelled' && (
          <div className="bg-gray-900 rounded-xl p-4 space-y-2">
            <h3 className="text-white font-semibold text-sm">Modo veedor</h3>
            <p className="text-gray-500 text-xs">
              Compartí este enlace con quien va a registrar el partido en vivo (goles, inicio). Puede entrar sin cuenta.
            </p>
            <button
              onClick={handleCopyVeedorLink}
              className="w-full border border-gray-700 rounded-lg py-2 text-sm text-gray-300 hover:border-emerald-500 hover:text-emerald-400 transition-colors"
            >
              {veedorCopied ? '✓ Link de veedor copiado' : '👁️ Copiar link de veedor'}
            </button>
          </div>
        )}

        {/* Invitar jugadores — organizer, toggle, last */}
        {canManage && (
          <div className="bg-gray-900 rounded-xl p-4 space-y-4">
            <button
              onClick={() => setShowInvite(v => !v)}
              className="w-full flex items-center justify-between"
            >
              <h3 className="text-white font-semibold">Invitar jugadores</h3>
              {showInvite
                ? <ChevronUp size={18} className="text-gray-400" />
                : <ChevronDown size={18} className="text-gray-400" />}
            </button>

            {showInvite && (isFull ? (
              <div className="bg-gray-800/60 border border-white/5 rounded-lg px-4 py-3">
                <p className="text-gray-300 text-sm font-medium">Cupo completo</p>
                <p className="text-gray-500 text-xs mt-0.5">No se pueden sumar jugadores hasta que se libere un lugar.</p>
              </div>
            ) : (
              <>
                <button
                  onClick={handleCopyLink}
                  className="w-full border border-gray-700 rounded-lg py-2 text-sm text-gray-300 hover:border-emerald-500 hover:text-emerald-400 transition-colors"
                >
                  {copied ? '✓ Link copiado' : '🔗 Copiar link de invitación'}
                </button>

                <div className="relative">
                  <input
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder="Buscar por nombre o usuario..."
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
                  />
                  {searching && (
                    <span className="absolute right-3 top-2.5 text-gray-500 text-sm">...</span>
                  )}
                </div>

                {/* Guest player — someone outside the platform */}
                <div className="pt-2 border-t border-white/5">
                  <p className="text-gray-500 text-xs mb-1.5">¿Sumás a alguien sin cuenta?</p>
                  <div className="flex gap-2">
                    <input
                      value={guestName}
                      onChange={e => setGuestName(e.target.value)}
                      placeholder="Nombre del invitado"
                      className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      onClick={handleAddGuest}
                      disabled={addingGuest || !guestName.trim()}
                      className="shrink-0 text-sm font-medium px-3 py-2 rounded-lg bg-emerald-500/20 text-emerald-400 disabled:opacity-40 hover:bg-emerald-500/30 transition-colors"
                    >
                      {addingGuest ? '...' : 'Agregar'}
                    </button>
                  </div>
                </div>

                {inviteSuccess && <p className="text-emerald-400 text-sm">{inviteSuccess}</p>}
                {searchError && <p className="text-red-400 text-xs">{searchError}</p>}
                {!searching && searchQuery.trim().length >= 2 && searchResults.length === 0 && !searchError && (
                  <p className="text-gray-500 text-sm">Sin resultados para "{searchQuery}"</p>
                )}

                {searchResults.length > 0 && (
                  <div className="space-y-2">
                    {searchResults.map((user) => {
                      const alreadyAdded = participantUserIds.has(user.id)
                      return (
                        <div key={user.id} className="flex items-center justify-between bg-gray-800 rounded-lg px-3 py-2">
                          <div>
                            <p className="text-white text-sm font-medium">{user.first_name} {user.last_name}</p>
                            <p className="text-gray-500 text-xs">@{user.username} · {formatPosition(user.general_position)}</p>
                          </div>
                          <button
                            onClick={() => handleInvite(user)}
                            disabled={alreadyAdded || inviting === user.id}
                            className="text-sm font-medium px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 disabled:opacity-40 hover:bg-emerald-500/30 transition-colors"
                          >
                            {alreadyAdded ? 'Ya agregado' : inviting === user.id ? '...' : 'Invitar'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </>
            ))}
          </div>
        )}

        {/* Navigate to live match if in progress */}
        {match.status === 'in_progress' && (
          <button
            onClick={() => navigate(`/matches/${match.id}/live`)}
            className="w-full bg-blue-500 hover:bg-blue-600 text-white font-semibold rounded-lg py-3 transition-colors"
          >
            Ver partido en vivo
          </button>
        )}

        {/* Cancel match — organizer only, before it starts */}
        {isOrganizer && (match.status === 'created' || match.status === 'full') && (
          cancelling ? (
            <div className="bg-red-950/40 border border-red-500/30 rounded-xl p-4 space-y-3">
              <p className="text-red-300 text-sm font-medium">¿Cancelar este partido?</p>
              <p className="text-gray-400 text-xs">Esta acción no se puede deshacer. Todos los participantes verán el partido como cancelado.</p>
              <div className="flex gap-3">
                <button
                  onClick={handleCancel}
                  className="flex-1 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold rounded-lg py-2.5 transition-colors"
                >
                  Sí, cancelar
                </button>
                <button
                  onClick={() => setCancelling(false)}
                  className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-semibold rounded-lg py-2.5 transition-colors"
                >
                  Volver
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setCancelling(true)}
              className="w-full border border-gray-700 hover:border-red-500 text-gray-500 hover:text-red-400 text-sm rounded-lg py-2.5 transition-colors"
            >
              Cancelar partido
            </button>
          )
        )}

        {/* Cancel attendance — player only, at the bottom, only if confirmed */}
        {canRespond && myConfirmed && (
          <button
            onClick={() => handleAttendance(myParticipant!.id, 'declined')}
            disabled={responding}
            className="w-full border border-gray-700 hover:border-red-500 text-gray-500 hover:text-red-400 disabled:opacity-50 text-sm rounded-lg py-2.5 transition-colors"
          >
            {responding ? 'Cancelando...' : 'Cancelar asistencia'}
          </button>
        )}

        {/* Cancelled banner */}
        {match.status === 'cancelled' && (
          <div className="bg-red-950/40 border border-red-500/30 rounded-xl p-4 text-center">
            <p className="text-red-400 font-semibold">Partido cancelado</p>
            <p className="text-gray-500 text-sm mt-1">Este partido no se jugará.</p>
          </div>
        )}

        {/* Footer del partido finalizado — fecha · hora · tiempo jugado · lugar */}
        {isFinished && (
          <div className="pt-5 mt-2 border-t border-white/5 text-center">
            <p className="text-gray-500 text-xs">
              <span className="capitalize">{formatMatchDate(match.match_date)}</span>
              {` · ${formatTime(match.start_time)}`}
              {` · ${match.duration_played_seconds != null ? `${formatDuration(match.duration_played_seconds)} jugados` : `${match.estimated_duration_minutes} min`}`}
              {match.location_name ? ` · ${match.location_name}` : ''}
            </p>
          </div>
        )}
      </div>

      {/* Admin confirm/cancel player — confirmation step */}
      {pendingAction && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-6"
          onClick={() => setPendingAction(null)}
        >
          <div
            className="bg-gray-900 border border-white/10 rounded-2xl p-5 w-full max-w-sm space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <p className="text-white font-semibold">
              {pendingAction.action === 'confirm' ? '¿Confirmar jugador?' : '¿Cancelar jugador?'}
            </p>
            <p className="text-gray-400 text-sm">
              {pendingAction.action === 'confirm'
                ? `Vas a confirmar la asistencia de ${participantFullName(pendingAction.participant)}.`
                : `Vas a cancelar la asistencia de ${participantFullName(pendingAction.participant)}.`}
            </p>
            <div className="flex gap-3">
              <button
                onClick={confirmPendingAction}
                disabled={responding}
                className={`flex-1 text-white text-sm font-semibold rounded-lg py-2.5 disabled:opacity-50 transition-colors ${
                  pendingAction.action === 'confirm'
                    ? 'bg-emerald-500 hover:bg-emerald-600'
                    : 'bg-red-500 hover:bg-red-600'
                }`}
              >
                {responding ? '...' : pendingAction.action === 'confirm' ? 'Sí, confirmar' : 'Sí, cancelar'}
              </button>
              <button
                onClick={() => setPendingAction(null)}
                className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-semibold rounded-lg py-2.5 transition-colors"
              >
                Volver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Player voting modal */}
      {showVoting && session && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-gray-900 border border-white/10 rounded-2xl p-5 w-full max-w-md my-8" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-white font-semibold">{iHaveVoted ? 'Editar mis votos' : 'Valorar jugadores'}</h3>
              <button onClick={() => setShowVoting(false)} className="text-gray-400 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>
            <PlayerVoting
              matchId={match.id}
              raterId={session.user.id}
              rateablePlayers={rateableForMe}
              existingVotes={myVotes}
              onDone={() => setShowVoting(false)}
              onVoted={refetchRatings}
            />
          </div>
        </div>
      )}
    </div>
  )
}
