import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { Home, PlusCircle, User } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'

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

  const itemBase = 'flex flex-col items-center gap-1 px-5 py-1.5 rounded-xl transition-all'

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-gray-950/90 backdrop-blur-xl border-t border-white/5 flex justify-around items-end py-2 z-50 safe-area-inset-bottom">
      {/* Inicio */}
      <NavLink to="/" end className={({ isActive }) => `${itemBase} ${isActive ? 'text-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}>
        {({ isActive }) => (
          <>
            <div className="relative flex items-center justify-center w-6 h-6">
              <Home size={22} strokeWidth={isActive ? 2.2 : 1.8} />
            </div>
            <span className="text-[10px] font-medium">Inicio</span>
          </>
        )}
      </NavLink>

      {/* Partido — live ball when a match is in progress, otherwise create */}
      {liveMatchId ? (
        <Link to={`/matches/${liveMatchId}/live`} className={`${itemBase} text-emerald-400 relative`}>
          <div className="relative w-6 h-9 flex items-start justify-center">
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-emerald-500/40 animate-ping" />
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/40 flex items-center justify-center text-2xl">
              ⚽
            </span>
          </div>
          <span className="text-[10px] font-semibold">En vivo</span>
        </Link>
      ) : (
        <NavLink to="/matches/new" className={({ isActive }) => `${itemBase} ${isActive ? 'text-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}>
          {({ isActive }) => (
            <>
              <div className="relative flex items-center justify-center w-6 h-6">
                <PlusCircle size={22} strokeWidth={isActive ? 2.2 : 1.8} />
              </div>
              <span className="text-[10px] font-medium">Partido</span>
            </>
          )}
        </NavLink>
      )}

      {/* Perfil */}
      <NavLink to="/profile" className={({ isActive }) => `${itemBase} ${isActive ? 'text-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}>
        {({ isActive }) => (
          <>
            <div className="relative flex items-center justify-center w-6 h-6">
              <User size={22} strokeWidth={isActive ? 2.2 : 1.8} />
            </div>
            <span className="text-[10px] font-medium">Perfil</span>
          </>
        )}
      </NavLink>
    </nav>
  )
}
