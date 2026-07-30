import { ArrowLeft, Star, Settings } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Z } from '@/components/ui/z'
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
  const navigate = useNavigate()
  return (
    <div
      className="sticky top-0 bg-canvas/90 backdrop-blur-xl border-b border-border"
      style={{ zIndex: Z.header }}
    >
      <div className="px-4 py-3 flex items-center gap-3">
        {/* Dentro de una pestaña, la flecha vuelve a la portada del evento */}
        <button
          onClick={() => (tab === 'portada' ? navigate(-1) : onTab('portada'))}
          aria-label={tab === 'portada' ? 'Volver' : 'Volver a la portada'}
          className="text-fg-muted hover:text-fg transition-colors shrink-0"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold text-fg truncate">{eventName}</h1>
          {subtitle && <p className="text-xs text-fg-muted truncate">{subtitle}</p>}
        </div>
        <button
          onClick={onToggleFavorite}
          disabled={savingFav}
          className={`p-1 transition-colors shrink-0 ${isFavorite ? 'text-attention' : 'text-fg-muted hover:text-attention'}`}
          title={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
        >
          <Star size={20} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
        <button onClick={onOpenAdmin} className="text-fg-muted hover:text-fg transition-colors p-1 shrink-0" title="Opciones">
          <Settings size={20} />
        </button>
      </div>

      {/* Las pestañas aparecen recién cuando se entró a una lista */}
      {tab !== 'portada' && (
        <div className="flex items-center gap-1 px-2">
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
    </div>
  )
}
