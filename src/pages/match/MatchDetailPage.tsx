import { useEffect, useState, useRef, useMemo } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { USER_COLUMNS, WITH_USER } from '@/lib/userColumns'
import { useAuthStore } from '@/store/authStore'
import { Settings } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { formatMatchDate, formatTime, isoDate } from '@/utils/formatters'
import { teamName, teamSizes, rowsForTeam, fitFormation } from '@/utils/formations'
import { bibPair } from '@/utils/bibs'
import {
  emptyMetrics, buildBalancedPlayers, balancedAssign, teamBalanceSummary,
  type BalancedPlayer,
} from '@/utils/teamBalance'
import { participantFullName, participantShortName, participantInitials, participantPhoto } from '@/utils/participants'
import { confirmAttendance } from '@/utils/attendanceActions'
import { matchPointsBreakdown, topScorerUserIds } from '@/utils/points'
import { loadEventInsights, type EventInsights } from '@/utils/eventInsights'
import { adjustedAttendance, NEUTRAL_ATTENDANCE } from '@/utils/attendance'
import { attendanceRanking, type AttendanceRank } from '@/utils/attendanceRank'
import { Spinner } from '@/components/ui/Spinner'
import {
  rateableParticipants, ratingsRevealed, averageByPlayer, computeMvps, topScorers, votersCount, goalsPerParticipant,
  parseFinalScore, requiredPlayers,
  type RatingRow,
} from '@/utils/matchStats'
import type { Assign } from '@/components/match/FormationBoard'
import { TeamBalancePanel } from '@/components/match/TeamBalancePanel'
import { MatchPrevia } from '@/components/match/detail/MatchPrevia'
import { MatchResult } from '@/components/match/detail/MatchResult'
import { MatchAdminTools } from '@/components/match/detail/MatchAdminTools'
import { MatchHero } from '@/components/match/detail/MatchHero'
import { MatchRoster } from '@/components/match/detail/MatchRoster'
import { MatchTeams } from '@/components/match/detail/MatchTeams'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { PlayerVoting } from '@/components/match/PlayerVoting'
import { WinnerPhoto } from '@/components/match/WinnerPhoto'
import { ShareCard } from '@/components/match/ShareCard'
import type { ShareCardData } from '@/utils/shareCard'
import type { TeamRatingEntry } from '@/components/match/TeamRatings'
import type { MatchWithDetails, MatchParticipantWithUser, UserProfile } from '@/types/app.types'
import type { Database } from '@/types/database.types'

type EventMemberRow = Database['public']['Tables']['event_members']['Row'] & { users: UserProfile }
type Goal = Database['public']['Tables']['goals']['Row']

// Valores de la app, para partidos que no tienen los suyos definidos.
const DEFAULT_VOTING_WINDOW_HOURS = 24
const DEFAULT_LATE_CANCEL_HOURS = 12

// El armado equilibrado necesita historial: por debajo de estos mínimos se usa
// el reparto aleatorio por posición de siempre.
const MIN_MATCHES_FOR_BALANCE = 5
const MIN_PLAYERS_FOR_BALANCE = 4

// El estado del partido lo muestra MatchHero.

// Las etiquetas de asistencia viven en MatchRoster, que es quien las muestra.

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
  const [searchResults, setSearchResults] = useState<UserProfile[]>([])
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
  // Tu respuesta cambió tu situación, y lo que la explica (tu puesto, por qué
  // entrás o esperás) está más abajo en la página. Sin esto el cambio pasa
  // desapercibido: el botón desaparece y nada más se mueve.
  const [statusFlash, setStatusFlash] = useState(false)
  const myStatusRef = useRef<HTMLDivElement>(null)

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
  // Los avisos de votación llegan con ?votar=1 y abren la votación directo.
  const [searchParams, setSearchParams] = useSearchParams()
  const cameToVote = searchParams.has('votar')

  // Promedio de asistencia ajustado de partidos anteriores del evento (prioridad invitados/lista de espera)
  const [attendanceScore, setAttendanceScore] = useState<Record<string, number>>({})
  // PJ por usuario en el evento (para ordenar la lista de asistentes)
  const [playedMap, setPlayedMap] = useState<Record<string, number>>({})

  // "La previa" — datos del evento para mostrar antes del partido (created/full)
  const [insights, setInsights] = useState<EventInsights | null>(null)
  const [eventName, setEventName] = useState<string | null>(null)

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
    // Mismas formaciones que usa FormationBoard, para que los slot_index
    // coincidan: mismo plantel de entrada y mismo fitFormation.
    const squad = players.map(p => p.position)
    const assign = balancedAssign(
      scored,
      rowsForTeam(fitFormation(match.formation_a, sizeA, squad), sizeA),
      rowsForTeam(fitFormation(match.formation_b, sizeB, squad), sizeB),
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
        const { data } = await supabase.from('match_participants').select(WITH_USER).eq('match_id', match.id)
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

  // Traer a la vista la tarjeta de tu situación y resaltarla un momento.
  // Va en efecto y no en el handler porque cuando el handler termina el bloque
  // de "Voy / No voy" todavía no se desmontó: la tarjeta está en una posición
  // que no es la que va a quedar, y el scroll caería en cualquier lado.
  useEffect(() => {
    if (!statusFlash) return
    myStatusRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const t = window.setTimeout(() => setStatusFlash(false), 1600)
    return () => window.clearTimeout(t)
  }, [statusFlash])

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
      setResponding(true)
      // La confirmación vive en utils/attendanceActions para que Home y esta
      // pantalla no diverjan (cupo, solapamiento y alta en el evento).
      const result = await confirmAttendance({
        participantId,
        userId: participant?.user_id ?? null,
        match,
        confirmedCount: participants.filter(p => p.attendance_status === 'confirmed').length,
      })
      if (!result.ok) {
        setActionError(result.error)
        setResponding(false)
        return
      }
      setActionError(null)
    } else {
      setResponding(true)
      const wasConfirmed = participant?.attendance_status === 'confirmed'
      // Cancelar con menos de 12h estando confirmado marca late_cancel: la
      // penalización (-2) se materializa al finalizar el partido (recálculo).
      const matchStart = new Date(`${match.match_date}T${match.start_time}`)
      const hoursUntilMatch = (matchStart.getTime() - Date.now()) / 3600000
      const lateCancel = wasConfirmed
        && hoursUntilMatch < (match.late_cancel_hours ?? DEFAULT_LATE_CANCEL_HOURS)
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
    // Solo cuando respondiste vos: el admin que confirma a otro no tiene
    // ninguna situación propia que mirar.
    if (participant?.user_id && participant.user_id === session?.user.id) setStatusFlash(true)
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
      .select(WITH_USER)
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
        // Se trae el nombre del evento para el título de la ficha.
        supabase.from('matches').select('*, events(event_name)').eq('id', id!).single(),
        supabase
          .from('match_participants')
          .select(WITH_USER)
          .eq('match_id', id!),
      ])

      if (matchError) {
        setError('Partido no encontrado.')
      } else {
        const row = matchData as unknown as (MatchWithDetails & { events: { event_name: string } | null })
        setEventName(row.events?.event_name ?? null)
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
            .select(WITH_USER)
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
          const minRequired = requiredPlayers(matchData)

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
          .select(USER_COLUMNS)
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

  async function handleInvite(user: UserProfile) {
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
        .select(WITH_USER)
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
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (error || !match) {
    return (
      <div className="min-h-screen bg-canvas">
        <PageHeader title="Partido" />
        <p className="text-live p-4">{error ?? 'Error al cargar el partido.'}</p>
      </div>
    )
  }

  const isOrganizer = session?.user.id === match.created_by
  const isMatchAdmin = isOrganizer || isEventAdmin
  const confirmed = participants.filter((p) => p.attendance_status === 'confirmed')
  const confirmedCount = confirmed.length
  const participantUserIds = new Set(participants.map((p) => p.user_id))
  const minRequired = requiredPlayers(match)
  const bibs = bibPair(match)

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
        teamAName={teamName('A', match)}
        teamBName={teamName('B', match)}
        bibs={bibs}
        composition={{ a: compFor('A'), b: compFor('B') }}
        note={teamsLocked
          ? 'Calculado con valoración, puntos, goles, resultados y asistencia del evento.'
          : 'Previa: se recalcula sola a medida que confirman jugadores, hasta que un admin la confirme.'}
      />
    )
  }

  // Goles + puntuación por participante. NO decide equipos: solo desempata a
  // quién se para más adelante cuando dos declararon la misma posición y no
  // entran los dos en su línea. Manda el dato del evento; si el evento todavía
  // no tiene historial, los puntos globales del jugador.
  const attackByParticipant: Record<string, number> = {}
  for (const p of confirmed) {
    const uid = p.user_id
    const eventPoints = uid ? insights?.eventPointsByUser[uid] : undefined
    attackByParticipant[p.id] = uid == null
      ? 0
      : eventPoints != null
        ? (insights?.goalsByUser[uid] ?? 0) + eventPoints
        : p.users?.global_points ?? 0
  }

  // Props comunes de los tres montajes del tablero.
  const boardProps = {
    matchId: match.id,
    confirmed,
    initialFormationA: match.formation_a,
    initialFormationB: match.formation_b,
    initialTeamAName: match.team_a_name,
    initialTeamBName: match.team_b_name,
    bibs,
    locked: teamsLocked,
    preview: balanced?.assign ?? null,
    attack: attackByParticipant,
    renderBalance,
    goalsByParticipant: goalsPerParticipant(goals, confirmed),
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

  // El mismo número de prioridad, contado como puesto. Se calcula sobre los
  // miembros activos del evento y no sobre los convocados a este partido:
  // "puesto 3 de 26" habla de tu lugar en el grupo, que es lo que decide si
  // entrás. En partido suelto (sin evento) no hay grupo contra el cual rankear.
  //
  // Sin historial no hay ranking: si el evento todavía no jugó nada, todos
  // están en el valor neutro y decirles "puesto 1 de 26" a los 26 es mentirles.
  const hasAttendanceHistory = Object.keys(attendanceScore).length > 0
  const attendanceRank = match.event_id && hasAttendanceHistory
    ? attendanceRanking(eventMembers.map(m => m.user_id), attendanceScore)
    : {}
  const rankOf = (uid: string | null | undefined) => (uid ? attendanceRank[uid] ?? null : null)
  const myRank = rankOf(session?.user.id)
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
  const votingWindowHours = match.voting_window_hours ?? DEFAULT_VOTING_WINDOW_HOURS
  const votingCutoffMs = match.finished_at ? new Date(match.finished_at).getTime() + votingWindowHours * 3600_000 : null
  const votingOpen = isFinished && (votingCutoffMs == null || nowTs <= votingCutoffMs)
  const ratingsInWindow = votingCutoffMs == null
    ? matchRatings
    : matchRatings.filter(r => !r.created_at || new Date(r.created_at).getTime() <= votingCutoffMs)

  const revealed = ratingsRevealed(ratingsInWindow, eligible, match.mvp_quorum_pct ?? 50)
  const avgByPlayer = averageByPlayer(ratingsInWindow)
  const mvps = revealed ? computeMvps(ratingsInWindow, confirmed) : []
  const scorers = topScorers(goals, participants)
  // El resultado escrito al finalizar manda sobre el conteo de goles: si el
  // partido se jugó sin cargar los goles en vivo, los goles son cero pero el
  // resultado cargado a mano es el de verdad. La lista del evento ya usaba
  // final_score, así que el detalle mostraba 0-0 para el mismo partido.
  const manualScore = parseFinalScore(match.final_score)
  const finalA = manualScore?.a ?? goals.filter(g => g.team === 'A').length
  const finalB = manualScore?.b ?? goals.filter(g => g.team === 'B').length
  const iAmEligibleVoter = confirmedRegistered.some(p => p.user_id === session?.user.id)
  const rateableForMe = confirmedRegistered.filter(p => p.user_id !== session?.user.id)
  const iHaveVoted = myVotes != null
  const votedCount = votersCount(ratingsInWindow)
  // El aviso se puede tocar tarde, o después de haber votado: ahí se ve el partido.
  const votingFromLink = cameToVote && iAmEligibleVoter && votingOpen && !iHaveVoted && rateableForMe.length > 0
  const closeVoting = () => {
    setShowVoting(false)
    if (cameToVote) setSearchParams({}, { replace: true })
  }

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

  // Los datos de la card compartible. Se arma acá porque todo esto ya está
  // calculado para la pantalla y la card no tiene que volver a pedirlo.
  //
  // El que pidió que le borren los datos NO aparece: adentro de la app su fila
  // dice "Datos eliminados por el jugador", pero esta imagen sale hacia una
  // story y ahí no hay forma de desdecirse.
  const shareable = (p: MatchParticipantWithUser | null) => !!p && !p.data_removed
  const shareData: ShareCardData = {
    scoreA: finalA,
    scoreB: finalB,
    teamAName: teamName('A', match),
    teamBName: teamName('B', match),
    bibAColor: bibs.a.color,
    bibBColor: bibs.b.color,
    winner: match.winning_team,
    dateLabel: formatMatchDate(match.match_date),
    timeLabel: formatTime(match.start_time),
    venue: match.location_name,
    eventName,
    mvps: mvps
      .filter(m => shareable(m.participant))
      .map(m => ({ name: participantShortName(m.participant), detail: m.avg.toFixed(1) })),
    scorers: topScorerLines
      .filter(s => shareable(s.participant))
      .map(s => ({
        name: participantShortName(s.participant!),
        detail: `${s.count} ${s.count === 1 ? 'gol' : 'goles'}`,
      })),
    photoUrl: match.winner_photo_url,
  }

  return (
    <div className="min-h-screen bg-canvas">
      <PageHeader
        title="Detalle del partido"
        rightAction={canManage ? (
          <button
            onClick={() => navigate(`/matches/${match.id}/edit`)}
            className="text-fg-muted hover:text-fg transition-colors p-1"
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
            : match.winning_team === 'A' ? `Ganó ${teamName('A', match)}`
            : match.winning_team === 'B' ? `Ganó ${teamName('B', match)}`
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
          <div className="bg-attention/10 border border-attention/25 rounded-2xl p-4 space-y-3">
            <p className="text-attention text-sm font-semibold">Pocos jugadores confirmados</p>
            <p className="text-fg text-sm">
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
                className="flex-1 bg-live/20 hover:bg-live/30 text-live text-sm font-semibold rounded-xl py-2.5 transition-colors"
              >
                Cancelar partido
              </button>
              <button
                onClick={() => setShowLowAttendanceWarning(false)}
                className="flex-1 bg-accent/20 hover:bg-accent-hover/30 text-accent text-sm font-semibold rounded-xl py-2.5 transition-colors"
              >
                Jugar igual
              </button>
            </div>
          </div>
        )}

        <MatchHero
          match={match}
          eventName={eventName}
          confirmedCount={confirmedCount}
          waitlistCount={participants.filter(p => p.attendance_status === 'waitlist').length}
        />

        {/* Qué pasó en el partido — solo cuando está finalizado */}
        {isFinished && (
          <MatchResult
            match={match}
            data={{
              finalA, finalB, scorers, topScorerLines, mvps, goals, pointsRows,
              teamARatings, teamBRatings, eligible, votedCount, revealed,
              quorumPct: match.mvp_quorum_pct ?? 50,
              iAmEligibleVoter, votingOpen, iHaveVoted,
              votingClosesAt: votingCutoffMs != null ? new Date(votingCutoffMs) : null,
            }}
            onOpenVoting={() => setShowVoting(true)}
          />
        )}

        {/* El partido terminado es lo único que el jugador tiene para mostrar:
            que se pueda sacar de la app. Ver D-038. */}
        {isFinished && (
          <ShareCard
            data={shareData}
            filename={`playos-${match.match_date}.png`}
            shareText={`${teamName('A', match)} ${finalA}-${finalB} ${teamName('B', match)}`}
          />
        )}

        {actionError && (
          <div className="bg-live/10 border border-live/30 rounded-xl p-3">
            <p className="text-live text-sm">{actionError}</p>
          </div>
        )}

        {/* Quick confirm / reject — invited player, prominent action right under the detail */}
        {canRespond && myCanConfirm && (
          <div className="space-y-2">
            <button
              onClick={() => handleAttendance(myParticipant!.id, 'confirmed')}
              disabled={responding}
              className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-on-accent font-semibold rounded-xl py-3.5 transition-all"
            >
              {responding ? 'Guardando…' : 'Voy'}
            </button>
            {myParticipant?.attendance_status === 'invited' && (
              <button
                onClick={() => handleAttendance(myParticipant!.id, 'declined')}
                disabled={responding}
                className="w-full border border-border hover:border-live text-fg-muted hover:text-live disabled:opacity-50 text-sm rounded-xl py-2.5 transition-colors"
              >
                No voy
              </button>
            )}
          </div>
        )}

        {/* Match-time prompt — solo aparece desde 15 min antes de la hora fijada */}
        {canManage && canStart && (
          <div className="bg-blue-500/10 border border-blue-500/30 rounded-2xl p-4 space-y-3">
            <p className="text-attention text-sm font-semibold">Es la hora del partido</p>
            <p className="text-fg text-sm">¿Ya empezó? Iniciá el partido para registrar los goles en vivo.</p>
            <button
              onClick={handleStartMatch}
              disabled={confirmedCount < 2}
              className="w-full bg-blue-500 hover:bg-blue-600 disabled:opacity-50 text-white font-semibold rounded-xl py-2.5 transition-colors"
            >
              Iniciar partido
            </button>
          </div>
        )}

        {/* La previa — lo que dice el historial del evento */}
        {!isFinished && match.event_id && insights && confirmedCount > 0 && (
          <MatchPrevia
            match={match}
            participants={participants}
            confirmed={confirmed}
            insights={insights}
            playedMap={playedMap}
            hasBalancedPanel={balanced != null}
          />
        )}

        {/* Equipos para admins: armarlos mientras se puede, mirarlos después */}
        {((canManage && confirmedCount >= 2) || (isMatchAdmin && !canManage && teamsFormed)) && (
          <MatchTeams
            board={boardProps}
            canEdit={canManage && confirmedCount >= 2}
            collapsible={canManage}
            open={showTeamFormation}
            onToggle={() => setShowTeamFormation(v => !v)}
            onSaved={() => fetchParticipants()}
            confirmedCount={confirmedCount}
          />
        )}

        {/* Tu situación en este partido, en una línea */}
        {isOpen && myParticipant && !isOrganizer && (
          <div
            ref={myStatusRef}
            aria-live="polite"
            className={`rounded-card border p-3 text-xs leading-relaxed transition-all duration-300 ${
              statusFlash ? 'ring-2 ring-accent' : 'ring-0 ring-transparent'
            } ${
              myConfirmed ? 'border-accent/30 bg-accent/8 text-fg'
              : myParticipant.attendance_status === 'declined' ? 'border-border bg-surface text-fg-muted'
              : 'border-attention/30 bg-attention/8 text-fg'
            }`}
          >
            {myConfirmed && (
              <>
                <b className="text-accent">Vas.</b> Ya tenés tu lugar en este partido.
                {myRank && <RankLine rank={myRank} />}
              </>
            )}
            {myParticipant.attendance_status === 'invited' && (
              cutoffPassed
                ? <><b className="text-attention">Te falta responder.</b> Cerró el plazo: si no decís que vas, liberás tu lugar.</>
                : <><b className="text-attention">Te falta responder.</b> Tenés hasta las {formatTime(`${cutoffDate.getHours()}:${cutoffDate.getMinutes()}`)} del {formatMatchDate(isoDate(cutoffDate))}, {cutoffHours} h antes del partido.</>
            )}
            {myParticipant.attendance_status === 'waitlist' && (
              <>
                <b className="text-attention">Estás en espera{myWaitlistPos != null ? `, puesto ${myWaitlistPos}` : ''}.</b>{' '}
                {myWaitlistPos != null
                  ? `Entrás si se liberan ${myWaitlistPos} lugar${myWaitlistPos > 1 ? 'es' : ''}: cuando alguien baja, sube el de mayor prioridad. `
                  : 'Entrás si se libera un lugar. '}
                {!cutoffPassed && `Los que no responden ${cutoffHours} h antes liberan el suyo. `}
                Entran los que vinieron más.
                {myRank && <RankLine rank={myRank} />}
              </>
            )}
            {myParticipant.attendance_status === 'declined' && 'Dijiste que no vas a este partido.'}
          </div>
        )}

        {/* Los confirmados ven la cancha: la previa equilibrada mientras no esté
            confirmada, y los equipos definitivos después. Invitados y lista de
            espera siguen viendo la lista de jugadores. */}
        {!isMatchAdmin && (teamsFormed || (myConfirmed && balanced)) ? (
          <MatchTeams
            board={boardProps}
            canEdit={false}
            collapsible={false}
            open
            onToggle={() => {}}
            onSaved={() => {}}
            confirmedCount={confirmedCount}
          />
        ) : (
          <MatchRoster
            match={match}
            participants={visibleParticipants}
            open={showPlayers}
            onToggle={() => setShowPlayers(v => !v)}
            isAdmin={isMatchAdmin}
            isOpenMatch={isOpen}
            isFull={isFull}
            responding={responding}
            cutoffHours={cutoffHours}
            rankOf={rankOf}
            globalRating={playerRatings}
            matchRating={ratings}
            ratingsRevealed={revealed}
            onAct={(participant, action) => setPendingAction({ participant, action })}
          />
        )}

        {/* Herramientas de admin: veedor, invitar y cancelar */}
        <MatchAdminTools
          canEditSlots={isMatchAdmin && (match.status === 'created' || match.status === 'full')}
          totalSlots={match.total_slots}
          confirmedCount={confirmedCount}
          editingSlots={editingSlots}
          newSlots={newSlots}
          savingSlots={savingSlots}
          onStartEditSlots={() => { setEditingSlots(true); setNewSlots(match.total_slots) }}
          onNewSlotsChange={setNewSlots}
          onCancelEditSlots={() => { setEditingSlots(false); setNewSlots('') }}
          onSaveSlots={handleChangeSlots}
          showVeedor={isOrganizer && match.status !== 'finished' && match.status !== 'cancelled'}
          veedorCopied={veedorCopied}
          onCopyVeedor={handleCopyVeedorLink}
          canInvite={canManage}
          inviteOpen={showInvite}
          onToggleInvite={() => setShowInvite(v => !v)}
          isFull={isFull}
          inviteCopied={copied}
          onCopyInvite={handleCopyLink}
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          searching={searching}
          searchResults={searchResults}
          searchError={searchError}
          inviteSuccess={inviteSuccess}
          inviting={inviting}
          alreadyInvited={(id) => participantUserIds.has(id)}
          onInvite={handleInvite}
          guestName={guestName}
          onGuestNameChange={setGuestName}
          addingGuest={addingGuest}
          onAddGuest={handleAddGuest}
          canCancelMatch={isOrganizer && (match.status === 'created' || match.status === 'full')}
          cancelling={cancelling}
          onStartCancel={() => setCancelling(true)}
          onAbortCancel={() => setCancelling(false)}
          onConfirmCancel={handleCancel}
        />

        {/* Ir al partido en vivo */}
        {match.status === 'in_progress' && (
          <Button full size="lg" onClick={() => navigate(`/matches/${match.id}/live`)}>
            Ver el partido en vivo
          </Button>
        )}

        {/* Cancel attendance — player only, at the bottom, only if confirmed */}
        {canRespond && myConfirmed && (
          <button
            onClick={() => handleAttendance(myParticipant!.id, 'declined')}
            disabled={responding}
            className="w-full border border-border hover:border-live text-fg-muted hover:text-live disabled:opacity-50 text-sm rounded-lg py-2.5 transition-colors"
          >
            {responding ? 'Cancelando...' : 'Cancelar asistencia'}
          </button>
        )}

        {/* Cancelled banner */}
        {match.status === 'cancelled' && (
          <div className="bg-live/10 border border-live/30 rounded-xl p-4 text-center">
            <p className="text-live font-semibold">Partido cancelado</p>
            <p className="text-fg-muted text-sm mt-1">Este partido no se jugará.</p>
          </div>
        )}

        {/* La fecha, la hora, el lugar y el tiempo jugado ya los muestra MatchHero. */}
      </div>

      {/* Admin confirm/cancel player — confirmation step */}
      <Sheet
        open={pendingAction != null}
        onClose={() => setPendingAction(null)}
        title={pendingAction?.action === 'confirm' ? '¿Confirmar jugador?' : '¿Bajar del partido?'}
      >
        {pendingAction && (
          <>
            <p className="text-sm text-fg-muted">
              {pendingAction.action === 'confirm'
                ? `Vas a darle el lugar a ${participantFullName(pendingAction.participant)}.`
                : `Vas a liberar el lugar de ${participantFullName(pendingAction.participant)}.`}
            </p>
            <div className="flex gap-2">
              <Button
                className="flex-1"
                variant={pendingAction.action === 'confirm' ? 'primary' : 'dangerSolid'}
                disabled={responding}
                onClick={confirmPendingAction}
              >
                {responding ? '…' : pendingAction.action === 'confirm' ? 'Sí, confirmar' : 'Sí, bajar'}
              </Button>
              <Button variant="secondary" className="flex-1" onClick={() => setPendingAction(null)}>
                Volver
              </Button>
            </div>
          </>
        )}
      </Sheet>

      {/* Player voting modal */}
      <Sheet
        open={(showVoting || votingFromLink) && session != null}
        onClose={closeVoting}
        title={iHaveVoted ? 'Editar mis votos' : 'Valorar jugadores'}
      >
        {session && (
          <PlayerVoting
            matchId={match.id}
            raterId={session.user.id}
            rateablePlayers={rateableForMe}
            existingVotes={myVotes}
            onDone={closeVoting}
            onVoted={refetchRatings}
          />
        )}
      </Sheet>
    </div>
  )
}

/**
 * Tu asistencia y tu puesto, en la tarjeta de situación.
 *
 * Es la traducción del número que decide la convocatoria: sin esto, el jugador
 * ve que entró o que quedó en espera pero nunca por qué.
 */
function RankLine({ rank }: { rank: AttendanceRank }) {
  return (
    <span className="tabular block mt-1 text-fg-muted">
      Tu asistencia: {rank.pct}% · puesto {rank.rank} de {rank.total}
    </span>
  )
}
