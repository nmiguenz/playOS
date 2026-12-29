import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { USER_COLUMNS, WITH_USER } from '@/lib/userColumns'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import { Spinner } from '@/components/ui/Spinner'
import { formatTime, calcNextEventDate } from '@/utils/formatters'
import type { Database } from '@/types/database.types'
import type { EventMember } from '@/types/app.types'
import { EventHeader } from '@/components/event/EventHeader'
import { EventOverview } from '@/components/event/EventOverview'
import { EventMatchesTab } from '@/components/event/EventMatchesTab'
import { EventStandingsTab } from '@/components/event/EventStandingsTab'
import { EventAdminPanel } from '@/components/event/EventAdminPanel'
import { PlayerCardModal } from '@/components/event/PlayerCardModal'
import type { EventStandings, EventSummary, EventTab } from '@/components/event/types'

type Event = Database['public']['Tables']['events']['Row']
type Match = Database['public']['Tables']['matches']['Row']

const FREQUENCY_LABEL: Record<string, string> = { weekly: 'Semanal', biweekly: 'Quincenal' }
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session, userProfile, setUserProfile } = useAuthStore()
  const [savingFav, setSavingFav] = useState(false)

  const [event, setEvent] = useState<Event | null>(null)
  const [matches, setMatches] = useState<Match[]>([])
  const [members, setMembers] = useState<EventMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [standingsData, setStandingsData] = useState<EventStandings | null>(null)
  const [summary, setSummary] = useState<EventSummary | null>(null)

  const [tab, setTab] = useState<EventTab>('portada')
  // Cupos del próximo partido, para el marcador de la portada.
  const [upcomingSlots, setUpcomingSlots] = useState<{ confirmed: number; waitlist: number } | null>(null)
  const [adminOpen, setAdminOpen] = useState(false)
  const [selectedPlayer, setSelectedPlayer] = useState<EventMember['users'] | null>(null)

  // Admin member management state
  const [leaving, setLeaving] = useState(false)
  const [removingMember, setRemovingMember] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<EventMember['users'][]>([])
  const [searching, setSearching] = useState(false)
  const [inviting, setInviting] = useState<string | null>(null)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const myMembership = members.find(m => m.user_id === session?.user.id)
  const isAdmin = myMembership?.role === 'admin'
  // Un evento finalizado está archivado: no se le agregan partidos nuevos.
  const canCreateMatch = isAdmin && (event?.is_active ?? false)
  const isOriginalOrganizer = event?.main_organizer_id === session?.user.id

  const upcomingMatch = matches.find(m => ['created', 'full', 'in_progress'].includes(m.status))
  const lastFinishedMatch = matches.find(m => m.status === 'finished')
  const activeMembers = members.filter(m => m.status === 'active')

  useEffect(() => {
    if (!id) return
    load()
    const sub = supabase
      .channel(`event_members:${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_members', filter: `event_id=eq.${id}` }, () => loadMembers())
      .subscribe()
    return () => { sub.unsubscribe() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  async function load() {
    setLoading(true)
    setError(null)

    const [{ data: eventData, error: eventError }, { data: matchData }] = await Promise.all([
      supabase.from('events').select('*').eq('id', id!).single(),
      supabase.from('matches').select('*').eq('event_id', id!).order('match_date', { ascending: false }).limit(50),
    ])

    if (eventError) {
      setError('Evento no encontrado.')
    } else {
      setEvent(eventData)
      const allMatches = matchData ?? []
      setMatches(allMatches)

      const finished = allMatches.filter(m => m.status === 'finished')
      const finishedIds = finished.map(m => m.id)

      // Win distribution
      let winA = 0, winDraw = 0, winB = 0
      for (const m of finished) {
        if (m.winning_team === 'A') winA++
        else if (m.winning_team === 'B') winB++
        else if (m.winning_team === 'draw') winDraw++
      }

      if (finishedIds.length > 0) {
        const [{ data: partData }, { data: ratingData }, { data: goalData }] = await Promise.all([
          supabase.from('match_participants').select('user_id, attendance_status, team, data_removed, match_id, matches(winning_team)').in('match_id', finishedIds).in('attendance_status', ['confirmed', 'absent']),
          supabase.from('player_ratings').select('rated_user_id, rating, match_id').in('match_id', finishedIds),
          supabase.from('goals').select('scorer_id').in('match_id', finishedIds),
        ])

        const participationMap: Record<string, { played: number; invited: number }> = {}
        const resultsMap: Record<string, { g: number; e: number; p: number }> = {}
        // (user_id, match_id) con datos eliminados → no cuentan en ningún agregado
        const removed = new Set<string>()
        type PartRow = { user_id: string | null; attendance_status: string; team: 'A' | 'B' | null; data_removed: boolean; match_id: string; matches: { winning_team: 'A' | 'B' | 'draw' | null } | null }
        for (const row of (partData ?? []) as unknown as PartRow[]) {
          if (!row.user_id) continue
          if (row.data_removed) { removed.add(`${row.user_id}:${row.match_id}`); continue }
          if (!participationMap[row.user_id]) participationMap[row.user_id] = { played: 0, invited: 0 }
          participationMap[row.user_id].invited++
          if (row.attendance_status === 'confirmed') {
            participationMap[row.user_id].played++
            const wt = row.matches?.winning_team
            if (wt && row.team) {
              if (!resultsMap[row.user_id]) resultsMap[row.user_id] = { g: 0, e: 0, p: 0 }
              if (wt === 'draw') resultsMap[row.user_id].e++
              else if (wt === row.team) resultsMap[row.user_id].g++
              else resultsMap[row.user_id].p++
            }
          }
        }
        const ratingMap: Record<string, { sum: number; count: number }> = {}
        for (const r of (ratingData ?? []) as unknown as { rated_user_id: string; rating: number; match_id: string }[]) {
          if (removed.has(`${r.rated_user_id}:${r.match_id}`)) continue
          if (!ratingMap[r.rated_user_id]) ratingMap[r.rated_user_id] = { sum: 0, count: 0 }
          ratingMap[r.rated_user_id].sum += r.rating
          ratingMap[r.rated_user_id].count++
        }
        setStandingsData({ participationMap, ratingMap, resultsMap })

        const goals = goalData ?? []
        const goalsByScorer: Record<string, number> = {}
        for (const g of goals) {
          if (!g.scorer_id) continue
          goalsByScorer[g.scorer_id] = (goalsByScorer[g.scorer_id] ?? 0) + 1
        }
        const topScorers = Object.entries(goalsByScorer).map(([user_id, goals]) => ({ user_id, goals })).sort((a, b) => b.goals - a.goals)
        setSummary({
          finishedCount: finished.length,
          goalsTotal: goals.length,
          avgGoals: finished.length > 0 ? goals.length / finished.length : null,
          winA, winDraw, winB, topScorers,
        })
      } else {
        setStandingsData(null)
        setSummary({ finishedCount: 0, goalsTotal: 0, avgGoals: null, winA: 0, winDraw: 0, winB: 0, topScorers: [] })
      }
    }

    await loadMembers()
    setLoading(false)
  }

  async function loadMembers() {
    const { data } = await supabase
      .from('event_members')
      .select(WITH_USER)
      .eq('event_id', id!)
      .in('status', ['active', 'invited'])
      .order('points', { ascending: false })
    setMembers((data as unknown as EventMember[]) ?? [])
  }

  async function handleToggleFavorite() {
    if (!event || !session || savingFav) return
    setSavingFav(true)
    const next = userProfile?.favorite_event_id === event.id ? null : event.id
    await supabase.from('users').update({ favorite_event_id: next }).eq('id', session.user.id)
    if (userProfile) setUserProfile({ ...userProfile, favorite_event_id: next })
    setSavingFav(false)
  }

  // Cupos del próximo partido, para el marcador de la portada.
  useEffect(() => {
    if (!upcomingMatch) return
    let cancelled = false
    supabase
      .from('match_participants')
      .select('attendance_status')
      .eq('match_id', upcomingMatch.id)
      .then(({ data }) => {
        if (cancelled) return
        let confirmed = 0, waitlist = 0
        for (const p of (data ?? [])) {
          if (p.attendance_status === 'confirmed') confirmed++
          else if (p.attendance_status === 'waitlist') waitlist++
        }
        setUpcomingSlots({ confirmed, waitlist })
      })
    return () => { cancelled = true }
  }, [upcomingMatch?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  function handleCreateMatch() {
    if (!event) return
    const params = new URLSearchParams({ event_id: event.id })
    if (event.day_of_week != null) params.set('match_date', calcNextEventDate(event.day_of_week))
    if (event.start_time) params.set('start_time', event.start_time.slice(0, 5))
    if (lastFinishedMatch?.location_name) params.set('location_name', lastFinishedMatch.location_name)
    if (lastFinishedMatch?.location_address) params.set('location_address', lastFinishedMatch.location_address)
    if (lastFinishedMatch?.location_lat != null) params.set('location_lat', String(lastFinishedMatch.location_lat))
    if (lastFinishedMatch?.location_lng != null) params.set('location_lng', String(lastFinishedMatch.location_lng))
    if (lastFinishedMatch?.place_id) params.set('place_id', lastFinishedMatch.place_id)
    navigate(`/matches/new?${params.toString()}`)
  }

  function handleSearchChange(value: string) {
    setSearchQuery(value)
    if (searchTimeout.current) clearTimeout(searchTimeout.current)
    if (!value.trim()) { setSearchResults([]); return }
    searchTimeout.current = setTimeout(async () => {
      setSearching(true)
      const q = value.trim()
      const alreadyIn = members.map(m => m.user_id)
      const { data } = await supabase
        .from('users').select(USER_COLUMNS)
        .or(`username.ilike.%${q}%,first_name.ilike.%${q}%,last_name.ilike.%${q}%`)
        .neq('id', session?.user.id ?? '')
        .limit(10)
      setSearchResults((data ?? []).filter(u => !alreadyIn.includes(u.id)) as EventMember['users'][])
      setSearching(false)
    }, 300)
  }

  async function handleInvite(userId: string) {
    setInviting(userId)
    await supabase.from('event_members').insert({ event_id: id!, user_id: userId, role: 'member', status: 'invited' })
    setSearchQuery(''); setSearchResults([])
    await loadMembers()
    setInviting(null)
  }

  async function handlePromote(memberId: string) {
    await supabase.from('event_members').update({ role: 'admin' }).eq('id', memberId)
    await loadMembers()
  }
  async function handleDemote(memberId: string) {
    await supabase.from('event_members').update({ role: 'member' }).eq('id', memberId)
    await loadMembers()
  }
  async function handleIncludeMember(memberId: string) {
    await supabase.from('event_members').update({ status: 'active' }).eq('id', memberId)
    await loadMembers()
  }

  async function handleLeaveEvent() {
    if (!session || !id) return
    setLeaving(true)
    await supabase.from('event_members').update({ status: 'left' }).eq('event_id', id).eq('user_id', session.user.id)
    const activeMatchIds = matches.filter(m => ['created', 'full', 'in_progress'].includes(m.status)).map(m => m.id)
    if (activeMatchIds.length > 0) {
      await supabase.from('match_participants').update({ attendance_status: 'declined' })
        .in('match_id', activeMatchIds).eq('user_id', session.user.id)
        .in('attendance_status', ['confirmed', 'invited', 'waitlist'])
    }
    navigate('/', { replace: true })
  }

  async function handleRemoveMember(member: EventMember) {
    if (!confirm(`¿Eliminar a ${member.users.first_name} ${member.users.last_name} del evento?`)) return
    setRemovingMember(member.id)
    await supabase.from('event_members').update({ status: 'left' }).eq('id', member.id)
    await loadMembers()
    setRemovingMember(null)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (error || !event) {
    return (
      <div className="min-h-screen bg-canvas">
        <PageHeader title="Evento" />
        <p className="text-live p-4">{error ?? 'Error al cargar el evento.'}</p>
      </div>
    )
  }

  const subtitle = [
    event.frequency ? (FREQUENCY_LABEL[event.frequency] ?? event.frequency) : null,
    event.day_of_week != null ? DAYS[event.day_of_week] : null,
    event.start_time ? formatTime(event.start_time) : null,
  ].filter(Boolean).join(' · ') || null

  return (
    <div className="min-h-screen bg-canvas">
      <EventHeader
        eventName={event.event_name}
        subtitle={subtitle}
        isFavorite={userProfile?.favorite_event_id === event.id}
        savingFav={savingFav}
        onToggleFavorite={handleToggleFavorite}
        onOpenAdmin={() => setAdminOpen(true)}
        tab={tab}
        onTab={setTab}
      />

      {tab === 'portada' && (
        <EventOverview
          members={activeMembers}
          standings={standingsData}
          summary={summary}
          upcomingMatch={upcomingMatch}
          matches={matches}
          upcomingSlots={upcomingSlots}
          canCreateMatch={canCreateMatch}
          isFinished={!event.is_active}
          onCreateMatch={handleCreateMatch}
          onPlayer={setSelectedPlayer}
          onTab={setTab}
        />
      )}
      {tab === 'partidos' && (
        <EventMatchesTab matches={matches} canCreateMatch={canCreateMatch} onCreateMatch={handleCreateMatch} />
      )}
      {tab === 'posiciones' && (
        <EventStandingsTab members={activeMembers} standings={standingsData} onPlayer={setSelectedPlayer} />
      )}

      <EventAdminPanel
        open={adminOpen}
        event={event}
        members={members}
        isAdmin={isAdmin}
        isOriginalOrganizer={isOriginalOrganizer}
        sessionUserId={session?.user.id}
        searchQuery={searchQuery}
        searchResults={searchResults}
        searching={searching}
        inviting={inviting}
        removingMember={removingMember}
        leaving={leaving}
        onSearchChange={handleSearchChange}
        onInvite={handleInvite}
        onIncludeMember={handleIncludeMember}
        onPromote={handlePromote}
        onDemote={handleDemote}
        onRemoveMember={handleRemoveMember}
        onLeave={handleLeaveEvent}
        onEdit={() => navigate(`/events/${event.id}/edit`)}
        onClose={() => setAdminOpen(false)}
      />

      {selectedPlayer && (
        <PlayerCardModal
          user={selectedPlayer}
          eventId={event.id}
          standings={standingsData}
          summary={summary}
          pointsInEvent={members.find(m => m.user_id === selectedPlayer.id)?.points ?? 0}
          onClose={() => setSelectedPlayer(null)}
        />
      )}
    </div>
  )
}
