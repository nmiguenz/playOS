import { Star, Settings } from 'lucide-react'
import { AppBar } from '@/components/layout/AppBar'
import type { EventTab } from './types'

// La portada no es una pestaña: se llega volviendo con la flecha.
const TABS: { key: EventTab; label: string }[] = [
  { key: 'partidos', label: 'Partidos' },
  { key: 'posiciones', label: 'Posiciones' },
]

interface Props {
  eventName: string
  subtitle: string | null
  isFavorite: boolean
  savingFav: boolean
  onToggleFavorite: () => void
  onOpenAdmin: () => void
  tab: EventTab
  onTab: (t: EventTab) => void
}

export function EventHeader({
  eventName, subtitle, isFavorite, savingFav, onToggleFavorite, onOpenAdmin, tab, onTab,
}: Props) {
  return (
    <AppBar
      title={eventName}
      // Dentro de una pestaña, volver lleva a la portada del evento.
      showBack={tab === 'portada'}
      rightAction={
        <>
          <button
            onClick={onToggleFavorite}
            disabled={savingFav}
            aria-label={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
            className={`p-1.5 transition-colors ${isFavorite ? 'text-accent' : 'text-fg-muted hover:text-accent'}`}
          >
            <Star size={18} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
          <button
            onClick={onOpenAdmin}
            aria-label="Opciones del evento"
            className="p-1.5 text-fg-muted hover:text-fg transition-colors"
          >
            <Settings size={18} />
          </button>
        </>
      }
    >
      {subtitle && tab === 'portada' && (
        <p className="px-4 pb-2 -mt-1 text-xs text-fg-muted truncate">{subtitle}</p>
      )}

      {/* Las pestañas aparecen recién cuando se entró a una lista */}
      {tab !== 'portada' && (
        <div className="flex items-center gap-1 px-2">
          <button
            onClick={() => onTab('portada')}
            className="px-3 py-2.5 text-sm font-medium text-fg-muted hover:text-fg transition-colors"
          >
            Portada
          </button>
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => onTab(t.key)}
              className={`relative px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                tab === t.key ? 'text-fg' : 'text-fg-muted hover:text-fg'
              }`}
            >
              {t.label}
              {tab === t.key && <span className="absolute left-3 right-3 -bottom-px h-0.5 bg-accent rounded-full" />}
            </button>
          ))}
        </div>
      )}
    </AppBar>
  )
}
