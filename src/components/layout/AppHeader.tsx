import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, MessageSquare, ChevronRight } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { Sheet } from '@/components/ui/Sheet'
import { Z } from '@/components/ui/z'
import { userInitials } from '@/utils/participants'

type Pending = null | 'alertas' | 'chat'

// Lo que viene no se anuncia como "en construcción": se cuenta para qué va a
// servir, que es lo que hace que valga la pena esperarlo.
const SOON: Record<Exclude<Pending, null>, { title: string; body: string }> = {
  alertas: {
    title: 'Alertas',
    body: 'Te vamos a avisar cuando se abra un partido, cuando falte tu respuesta, cuando confirmen los equipos y cuando se libere un lugar si estás en espera.',
  },
  chat: {
    title: 'Conversaciones',
    body: 'Vas a poder coordinar con los del partido sin salir de la app.',
  },
}

interface Props {
  /** Evento favorito, para la segunda línea. */
  favorite?: { id: string; name: string } | null
}

export function AppHeader({ favorite }: Props) {
  const navigate = useNavigate()
  const userProfile = useAuthStore(s => s.userProfile)
  const [pending, setPending] = useState<Pending>(null)

  const firstName = userProfile?.display_name || userProfile?.first_name || ''
  const photo = userProfile?.profile_photo_url

  return (
    <>
      <header
        className="sticky top-0 bg-canvas/90 backdrop-blur-xl border-b border-border"
        style={{ zIndex: Z.header }}
      >
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            onClick={() => navigate('/profile')}
            className="flex items-center gap-3 min-w-0 flex-1 text-left"
            aria-label="Ir a mi perfil"
          >
            {photo ? (
              <img src={photo} alt="" className="h-10 w-10 rounded-full object-cover shrink-0" />
            ) : (
              <span className="h-10 w-10 rounded-full bg-surface-2 border border-border grid place-items-center text-xs font-semibold text-fg-muted shrink-0">
                {userProfile ? userInitials(userProfile) : '·'}
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-base font-semibold text-fg truncate">
                Hola, {firstName}
              </span>
            </span>
          </button>

          <button
            onClick={() => setPending('chat')}
            aria-label="Conversaciones"
            className="p-2 text-fg-muted hover:text-fg transition-colors"
          >
            <MessageSquare size={20} strokeWidth={1.8} />
          </button>
          <button
            onClick={() => setPending('alertas')}
            aria-label="Alertas"
            className="p-2 text-fg-muted hover:text-fg transition-colors"
          >
            <Bell size={20} strokeWidth={1.8} />
          </button>
        </div>

        {favorite && (
          <button
            onClick={() => navigate(`/events/${favorite.id}`)}
            className="w-full flex items-center gap-1 px-4 pb-2.5 -mt-1 text-left"
          >
            <span className="text-xs text-fg-muted truncate">{favorite.name}</span>
            <ChevronRight size={13} className="text-fg-muted shrink-0" />
          </button>
        )}
      </header>

      <Sheet
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending ? SOON[pending].title : undefined}
      >
        <p className="text-2xs uppercase tracking-wider font-semibold text-accent">Próximamente</p>
        <p className="text-sm text-fg-muted leading-relaxed">
          {pending ? SOON[pending].body : ''}
        </p>
      </Sheet>
    </>
  )
}
