import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { Home, CalendarDays, Plus, Users, User } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { Z } from '@/components/ui/Sheet'

type PartRow = { match_id: string; matches: { id: string; status: string } | null }

export function BottomNav() {
  const { session } = useAuthStore()
  const location = useLocation()
  const [liveMatchId, setLiveMatchId] = useState<string | null>(null)

  useEffect(() => {
    const uid = session?.user.id
    if (!uid) return
    let active = true

    async function check() {
      // Solo ve el VIVO: el organizador, los jugadores confirmados, y —si el
      // partido pertenece a un evento— los miembros activos de ese evento.
      const [{ data: mine }, { data: part }] = await Promise.all([
        supabase.from('matches').select('id').eq('status', 'in_progress').eq('created_by', uid!)
          .order('started_at', { ascending: false }).limit(1),
        supabase.from('match_participants').select('match_id, matches(id, status)')
          .eq('user_id', uid!).eq('attendance_status', 'confirmed'),
      ])
      let liveId: string | null = mine?.[0]?.id ?? null

      if (!liveId && part) {
        const rows = part as unknown as PartRow[]
        liveId = rows.find(r => r.matches?.status === 'in_progress')?.matches?.id ?? null
      }

      // Miembro de un evento con partido en curso (aunque no juegue)
      if (!liveId) {
        const { data: ev } = await supabase
          .from('event_members').select('event_id').eq('user_id', uid!).eq('status', 'active')
        const eventIds = (ev ?? []).map(e => e.event_id)
        if (eventIds.length > 0) {
          const { data: em } = await supabase
            .from('matches').select('id').eq('status', 'in_progress').in('event_id', eventIds)
            .order('started_at', { ascending: false }).limit(1)
          liveId = em?.[0]?.id ?? null
        }
      }

      if (active) setLiveMatchId(liveId)
    }

    check()
    const t = setInterval(check, 45000)
    return () => { active = false; clearInterval(t) }
  }, [session?.user.id, location.pathname])

  const item = (isActive: boolean) =>
    `flex flex-col items-center gap-1 px-3 py-1 rounded-lg transition-colors ${
      isActive ? 'text-accent' : 'text-fg-muted hover:text-fg'
    }`

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 bg-canvas/90 backdrop-blur-xl border-t border-border flex justify-around items-end py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
      style={{ zIndex: Z.nav }}
    >
      <NavLink to="/" end className={({ isActive }) => item(isActive)}>
        {({ isActive }) => (
          <>
            <Home size={21} strokeWidth={isActive ? 2.2 : 1.8} />
            <span className="text-2xs font-medium">Inicio</span>
          </>
        )}
      </NavLink>

      <NavLink to="/calendar" className={({ isActive }) => item(isActive)}>
        {({ isActive }) => (
          <>
            <CalendarDays size={21} strokeWidth={isActive ? 2.2 : 1.8} />
            <span className="text-2xs font-medium">Calendario</span>
          </>
        )}
      </NavLink>

      {/* Centro: crear partido, o el balón cuando hay uno en curso */}
      {liveMatchId ? (
        <Link to={`/matches/${liveMatchId}/live`} className="flex flex-col items-center gap-1 px-3 py-1 text-accent">
          <span className="relative w-11 h-6 flex items-start justify-center">
            <span className="absolute -top-4 h-11 w-11 rounded-full bg-accent/30 animate-ping" />
            <span className="absolute -top-4 h-11 w-11 rounded-full bg-accent grid place-items-center text-xl">⚽</span>
          </span>
          <span className="text-2xs font-semibold">En vivo</span>
        </Link>
      ) : (
        <NavLink to="/matches/new" className="flex flex-col items-center gap-1 px-3 py-1">
          <span className="h-9 w-9 rounded-full bg-accent text-on-accent grid place-items-center">
            <Plus size={20} strokeWidth={2.4} />
          </span>
          <span className="text-2xs font-medium text-fg-muted">Partido</span>
        </NavLink>
      )}

      <NavLink to="/events" className={({ isActive }) => item(isActive)}>
        {({ isActive }) => (
          <>
            <Users size={21} strokeWidth={isActive ? 2.2 : 1.8} />
            <span className="text-2xs font-medium">Eventos</span>
          </>
        )}
      </NavLink>

      <NavLink to="/profile" className={({ isActive }) => item(isActive)}>
        {({ isActive }) => (
          <>
            <User size={21} strokeWidth={isActive ? 2.2 : 1.8} />
            <span className="text-2xs font-medium">Perfil</span>
          </>
        )}
      </NavLink>
    </nav>
  )
}
