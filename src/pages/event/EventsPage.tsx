import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, ChevronDown, ChevronUp, Star, Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { Button } from '@/components/ui/Button'
import { EmptyState, SectionLabel, Skeleton } from '@/components/ui/Card'
import { AppBar } from '@/components/layout/AppBar'
import { formatTime } from '@/utils/formatters'
import type { Database } from '@/types/database.types'

type EventRow = Database['public']['Tables']['events']['Row']

interface Membership {
  role: 'member' | 'admin'
  status: string
  events: EventRow
}

const DAYS = ['Domingos', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábados']

// Cuántos eventos abiertos se muestran antes de ofrecer "ver todos".
const VISIBLE_OPEN = 3

function cadence(e: EventRow) {
  const parts: string[] = []
  if (e.day_of_week != null) parts.push(DAYS[e.day_of_week])
  if (e.start_time) parts.push(formatTime(e.start_time))
  if (e.location_name) parts.push(e.location_name)
  return parts.join(' · ')
}

function EventRowItem({ m, muted = false, onOpen }: {
  m: Membership
  muted?: boolean
  onOpen: (id: string) => void
}) {
  const e = m.events
  return (
    <button
      onClick={() => onOpen(e.id)}
      className={`w-full text-left rounded-card border border-border bg-surface p-3.5 flex items-center gap-3 hover:border-fg-muted/40 transition-colors ${
        muted ? 'opacity-60 hover:opacity-100' : ''
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-fg truncate">{e.event_name}</p>
        <p className="text-xs text-fg-muted truncate">
          {cadence(e)}{m.role === 'admin' ? ' · Sos admin' : ''}
        </p>
      </div>
      {muted && <span className="text-2xs text-fg-muted shrink-0">Finalizado</span>}
      <ChevronRight size={16} className="text-fg-muted shrink-0" />
    </button>
  )
}

export function EventsPage() {
  const navigate = useNavigate()
  const { session, userProfile } = useAuthStore()
  const [events, setEvents] = useState<Membership[]>([])
  const [invites, setInvites] = useState<Membership[]>([])
  const [loading, setLoading] = useState(true)
  const [showAllOpen, setShowAllOpen] = useState(false)
  const [showFinished, setShowFinished] = useState(false)

  useEffect(() => {
    const uid = session?.user.id
    if (!uid) return
    let cancelled = false

    ;(async () => {
      const { data } = await supabase
        .from('event_members')
        .select('role, status, events(*)')
        .eq('user_id', uid)
        .in('status', ['active', 'invited'])
      if (cancelled) return
      const rows = ((data ?? []) as unknown as Membership[]).filter(r => r.events)
      setEvents(rows.filter(r => r.status === 'active'))
      setInvites(rows.filter(r => r.status === 'invited'))
      setLoading(false)
    })()

    return () => { cancelled = true }
  }, [session?.user.id])

  async function acceptInvite(eventId: string) {
    const uid = session?.user.id
    if (!uid) return
    await supabase.from('event_members').update({ status: 'active' })
      .eq('event_id', eventId).eq('user_id', uid)
    const accepted = invites.find(i => i.events.id === eventId)
    setInvites(prev => prev.filter(i => i.events.id !== eventId))
    if (accepted) setEvents(prev => [...prev, { ...accepted, status: 'active' }])
  }

  // El favorito va arriba y NO se repite en la lista de abiertos.
  const favorite = events.find(m => m.events.id === userProfile?.favorite_event_id)
  const open = events.filter(m => m.events.is_active && m.events.id !== favorite?.events.id)
  const finished = events.filter(m => !m.events.is_active)
  const visibleOpen = showAllOpen ? open : open.slice(0, VISIBLE_OPEN)

  const nothing = !loading && events.length === 0 && invites.length === 0
  const openEvent = (eventId: string) => navigate(`/events/${eventId}`)

  return (
    <div>
      <AppBar
        rightAction={
          <Button size="sm" onClick={() => navigate('/events/new')} className="mr-1">
            <Plus size={15} /> Nuevo
          </Button>
        }
      />

      <div className="px-4 py-5 space-y-6">
        {invites.length > 0 && (
          <section className="space-y-2">
            <SectionLabel>Te invitaron</SectionLabel>
            {invites.map(i => (
              <div key={i.events.id} className="rounded-card border border-accent/30 bg-accent/8 p-3.5 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fg truncate">{i.events.event_name}</p>
                  <p className="text-xs text-fg-muted truncate">{cadence(i.events)}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => navigate(`/events/${i.events.id}`)}>Ver</Button>
                <Button size="sm" onClick={() => acceptInvite(i.events.id)}>Unirme</Button>
              </div>
            ))}
          </section>
        )}

        {loading && (
          <div className="space-y-2">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        )}

        {/* El favorito, solo */}
        {favorite && (
          <section className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Star size={12} className="text-accent fill-accent" />
              <SectionLabel>Tu evento</SectionLabel>
            </div>
            <EventRowItem m={favorite} onOpen={openEvent} />
          </section>
        )}

        {open.length > 0 && (
          <section className="space-y-2">
            <SectionLabel>
              {favorite ? 'Tus otros eventos' : 'Tus eventos'} · {open.length}
            </SectionLabel>
            {visibleOpen.map(m => <EventRowItem key={m.events.id} m={m} onOpen={openEvent} />)}
            {open.length > VISIBLE_OPEN && (
              <Button variant="ghost" full size="sm" onClick={() => setShowAllOpen(v => !v)}>
                {showAllOpen
                  ? 'Ver menos'
                  : `Ver los ${open.length - VISIBLE_OPEN} restantes`}
              </Button>
            )}
          </section>
        )}

        {/* Los finalizados quedan guardados pero no compiten con los activos */}
        {finished.length > 0 && (
          <section className="space-y-2">
            <button
              onClick={() => setShowFinished(v => !v)}
              className="w-full flex items-center justify-between"
              aria-expanded={showFinished}
            >
              <SectionLabel>Finalizados · {finished.length}</SectionLabel>
              {showFinished
                ? <ChevronUp size={16} className="text-fg-muted" />
                : <ChevronDown size={16} className="text-fg-muted" />}
            </button>
            {showFinished && finished.map(m => <EventRowItem key={m.events.id} m={m} muted onOpen={openEvent} />)}
          </section>
        )}

        {nothing && (
          <EmptyState
            title="Todavía no estás en ningún evento. Un evento agrupa los partidos que se repiten, como el de todos los martes."
            action={<Button size="sm" onClick={() => navigate('/events/new')}>Crear un evento</Button>}
          />
        )}
      </div>
    </div>
  )
}
