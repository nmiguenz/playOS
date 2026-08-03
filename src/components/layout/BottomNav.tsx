import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { Home, Plus, Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { Z } from '@/components/ui/z'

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
    `flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-full transition-colors ${
      isActive ? 'text-accent' : 'text-fg-muted hover:text-fg'
    }`

  // Flotante pero de lado a lado: despegada del borde para que se lea como un
  // objeto sobre el contenido, y a todo el ancho para que los tres destinos
  // queden repartidos y con área de toque grande.
  return (
    <nav
      className="fixed left-3 right-3 bottom-[calc(0.6rem+env(safe-area-inset-bottom))] flex items-center justify-around p-1.5 rounded-full bg-canvas/95 backdrop-blur-xl border border-border shadow-[0_8px_24px_-10px_rgba(0,0,0,.45)]"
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

      {/* El calendario vive en la barra de arriba: abajo quedan tres, con el
          botón de crear justo en el medio. */}

      {/* Centro: crear partido, o el balón cuando hay uno en curso */}
      {liveMatchId ? (
        <Link to={`/matches/${liveMatchId}/live`} className="flex flex-col items-center gap-0.5 px-3 py-0.5 text-live">
          <span className="relative h-8 w-8 grid place-items-center">
            <span className="absolute inset-0 rounded-full bg-live/30 animate-ping" />
            <span className="absolute inset-0 rounded-full bg-live grid place-items-center text-base">⚽</span>
          </span>
          <span className="text-2xs font-semibold">En vivo</span>
        </Link>
      ) : (
        <NavLink to="/matches/new" className="flex flex-col items-center gap-0.5 px-3 py-0.5">
          <span className="h-8 w-8 rounded-full bg-accent text-on-accent grid place-items-center">
            <Plus size={19} strokeWidth={2.4} />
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

      {/* Al perfil se llega por el avatar de la barra, que está en todas las
          pantallas: no hace falta gastar una pestaña acá. */}
    </nav>
  )
}
