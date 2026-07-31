import { useState, type ReactNode } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Bell, MessageSquare, CalendarDays, ChevronRight, ChevronLeft } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { Sheet } from '@/components/ui/Sheet'
import { Z } from '@/components/ui/z'
import { useCondensedHeader } from '@/hooks/useCondensedHeader'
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
  /**
   * Título de la pantalla. Si viene, la barra es de detalle: flecha + título,
   * y el avatar se va chiquito a la derecha.
   */
  title?: string
  showBack?: boolean
  /**
   * El título aparece en la barra recién al scrollear; hasta entonces lo muestra
   * la pantalla en grande. Es el patrón de los formularios.
   */
  collapseTitle?: boolean
  /** Saludo con "Hola,": exclusivo de la Home. */
  greeting?: boolean
  /** Evento favorito, para la segunda línea de la Home. */
  favorite?: { id: string; name: string } | null
  /** Acción propia de la pantalla, a la izquierda de los iconos. */
  rightAction?: ReactNode
  /** Contenido pegado abajo de la barra (por ejemplo, las pestañas del evento). */
  children?: ReactNode
}

/**
 * La única barra de la app.
 *
 * En las pantallas de pestaña muestra avatar y nombre; en las de detalle, la
 * flecha de volver y el título toman ese lugar. Al scrollear se condensa: se va
 * la segunda línea y el avatar se achica.
 */
export function AppBar({ title, showBack = true, collapseTitle = false, greeting = false, favorite, rightAction, children }: Props) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const userProfile = useAuthStore(s => s.userProfile)
  const [pending, setPending] = useState<Pending>(null)
  const condensed = useCondensedHeader()

  const firstName = userProfile?.display_name || userProfile?.first_name || ''
  const photo = userProfile?.profile_photo_url
  const isDetail = title != null
  const avatarSize = condensed || isDetail ? 'h-8 w-8' : 'h-10 w-10'
  // En el propio perfil el avatar llevaría a donde ya estás.
  const showAvatar = pathname !== '/profile'

  const avatar = (
    <button
      onClick={() => navigate('/profile')}
      aria-label="Ir a mi perfil"
      className="shrink-0"
    >
      {photo ? (
        <img src={photo} alt="" className={`${avatarSize} rounded-full object-cover transition-all duration-200`} />
      ) : (
        <span className={`${avatarSize} rounded-full bg-surface-2 border border-border grid place-items-center text-2xs font-semibold text-fg-muted transition-all duration-200`}>
          {userProfile ? userInitials(userProfile) : '·'}
        </span>
      )}
    </button>
  )

  // Calendario, chat y alertas van en las pantallas de pestaña. En las de
  // detalle la barra ya lleva flecha, título, las acciones propias y el avatar:
  // sumarle iconos la vuelve ilegible en un celular.
  const tabIcons = (
    <>
      <button
        onClick={() => navigate('/calendar')}
        aria-label="Calendario"
        aria-current={pathname === '/calendar' ? 'page' : undefined}
        className={`p-1.5 transition-colors ${
          pathname === '/calendar' ? 'text-accent' : 'text-fg-muted hover:text-fg'
        }`}
      >
        <CalendarDays size={19} strokeWidth={1.8} />
      </button>
      <button
        onClick={() => setPending('chat')}
        aria-label="Conversaciones"
        className="p-1.5 text-fg-muted hover:text-fg transition-colors"
      >
        <MessageSquare size={19} strokeWidth={1.8} />
      </button>
      <button
        onClick={() => setPending('alertas')}
        aria-label="Alertas"
        className="p-1.5 text-fg-muted hover:text-fg transition-colors"
      >
        <Bell size={19} strokeWidth={1.8} />
      </button>
    </>
  )

  return (
    <>
      <header
        className="sticky top-0 bg-canvas/90 backdrop-blur-xl border-b border-border"
        style={{ zIndex: Z.header }}
      >
        <div className="flex items-center gap-2 px-4 py-2.5">
          {isDetail ? (
            <>
              {showBack && (
                <button
                  onClick={() => navigate(-1)}
                  aria-label="Volver"
                  className="-ml-1.5 p-1.5 text-fg-muted hover:text-fg transition-colors shrink-0"
                >
                  <ChevronLeft size={20} />
                </button>
              )}
              <h1
                className={`text-base font-semibold text-fg truncate flex-1 transition-opacity duration-200 ${
                  collapseTitle && !condensed ? 'opacity-0' : 'opacity-100'
                }`}
              >
                {title}
              </h1>
              {rightAction}
              {showAvatar && avatar}
            </>
          ) : (
            <>
              {showAvatar && avatar}
              <button
                onClick={() => navigate('/profile')}
                className="min-w-0 flex-1 text-left"
              >
                <span className="block text-base font-semibold text-fg truncate">
                  {/* "Hola," solo en la Home, y solo mientras está expandida */}
                  {greeting && !condensed ? `Hola, ${firstName}` : firstName}
                </span>
              </button>
              {rightAction}
              {tabIcons}
            </>
          )}
        </div>

        {/* La segunda línea desaparece al condensar */}
        {favorite && !condensed && !isDetail && (
          <button
            onClick={() => navigate(`/events/${favorite.id}`)}
            className="w-full flex items-center gap-1 px-4 pb-2 -mt-1 text-left"
          >
            <span className="text-xs text-fg-muted truncate">{favorite.name}</span>
            <ChevronRight size={13} className="text-fg-muted shrink-0" />
          </button>
        )}

        {children}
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
