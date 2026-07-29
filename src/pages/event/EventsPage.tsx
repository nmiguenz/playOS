import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Star, Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { Button } from '@/components/ui/Button'
import { EmptyState, SectionLabel, Skeleton } from '@/components/ui/Card'
import { Z } from '@/components/ui/Sheet'
import { formatTime } from '@/utils/formatters'
import type { Database } from '@/types/database.types'

type EventRow = Database['public']['Tables']['events']['Row']

interface Membership {
  role: 'member' | 'admin'
  status: string
  events: EventRow
}

const DAYS = ['Domingos', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábados']

export function EventsPage() {
  const navigate = useNavigate()
  const { session, userProfile } = useAuthStore()
  const [events, setEvents] = useState<Membership[]>([])
  const [invites, setInvites] = useState<Membership[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const uid = session?.user.id
    if (!uid) return
    let cancelled = false

    supabase
      .from('event_members')
      .select('role, status, events(*)')
      .eq('user_id', uid)
      .in('status', ['active', 'invited'])
      .then(({ data }) => {
        if (cancelled) return
        const rows = ((data ?? []) as unknown as Membership[]).filter(r => r.events)
        setEvents(rows.filter(r => r.status === 'active'))
        setInvites(rows.filter(r => r.status === 'invited'))
        setLoading(false)
      })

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

  function cadence(e: EventRow) {
    const parts: string[] = []
    if (e.day_of_week != null) parts.push(DAYS[e.day_of_week])
    if (e.start_time) parts.push(formatTime(e.start_time))
    if (e.location_name) parts.push(e.location_name)
    return parts.join(' · ')
  }

  return (
    <div>
      <header
        className="sticky top-0 bg-canvas/90 backdrop-blur-xl border-b border-border"
        style={{ zIndex: Z.header }}
      >
        <div className="flex items-center justify-between px-4 py-3">
          <h1 className="text-base font-semibold text-fg">Eventos</h1>
          <Button size="sm" onClick={() => navigate('/events/new')}>
            <Plus size={15} /> Nuevo
          </Button>
        </div>
      </header>

      <div className="px-4 py-5 space-y-6">
        {invites.length > 0 && (
          <section className="space-y-2">
            <SectionLabel>Te invitaron</SectionLabel>
            {invites.map(i => (
              <div key={i.events.id} className="rounded-card border border-border bg-surface p-3.5 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fg truncate">{i.events.event_name}</p>
                  <p className="text-xs text-fg-muted truncate">{cadence(i.events)}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => navigate(`/events/${i.events.id}`)}>Ver</Button>
                <Button size="sm" onClick={() => acceptInvite(i.events.id)}>Unirme</Button>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-2">
          <SectionLabel>Tus eventos</SectionLabel>
          {loading ? (
            <>
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </>
          ) : events.length === 0 ? (
            <EmptyState
              title="Todavía no estás en ningún evento. Un evento agrupa los partidos que se repiten, como el de todos los martes."
              action={<Button size="sm" onClick={() => navigate('/events/new')}>Crear un evento</Button>}
            />
          ) : (
            events.map(({ events: e, role }) => (
              <button
                key={e.id}
                onClick={() => navigate(`/events/${e.id}`)}
                className="w-full text-left rounded-card border border-border bg-surface p-3.5 flex items-center gap-3 hover:border-fg-muted/40 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fg truncate flex items-center gap-1.5">
                    {e.id === userProfile?.favorite_event_id && (
                      <Star size={13} className="text-accent fill-accent shrink-0" />
                    )}
                    {e.event_name}
                  </p>
                  <p className="text-xs text-fg-muted truncate">
                    {cadence(e)}{role === 'admin' ? ' · Sos admin' : ''}
                  </p>
                </div>
                <ChevronRight size={16} className="text-fg-muted shrink-0" />
              </button>
            ))
          )}
        </section>
      </div>
    </div>
  )
}
