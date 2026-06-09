import { ArrowLeft, Star, Settings } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { EventTab } from './types'

const TABS: { key: EventTab; label: string }[] = [
  { key: 'resumen', label: 'Resumen' },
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
    <div className="sticky top-0 z-30 bg-gray-950/95 backdrop-blur-md border-b border-white/5">
      <div className="px-4 pt-5 pb-3 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-gray-300 hover:text-white transition-colors shrink-0">
          <ArrowLeft size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-white text-lg font-bold truncate">{eventName}</h1>
          {subtitle && <p className="text-gray-500 text-xs truncate">{subtitle}</p>}
        </div>
        <button
          onClick={onToggleFavorite}
          disabled={savingFav}
          className={`p-1 transition-colors shrink-0 ${isFavorite ? 'text-yellow-400' : 'text-gray-400 hover:text-yellow-400'}`}
          title={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
        >
          <Star size={20} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
        <button onClick={onOpenAdmin} className="text-gray-400 hover:text-white transition-colors p-1 shrink-0" title="Opciones">
          <Settings size={20} />
        </button>
      </div>

      <div className="flex items-center gap-1 px-2 overflow-x-auto">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => onTab(t.key)}
            className={`relative px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
              tab === t.key ? 'text-white' : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            {t.label}
            {tab === t.key && <span className="absolute left-3 right-3 -bottom-px h-0.5 bg-emerald-400 rounded-full" />}
          </button>
        ))}
      </div>
    </div>
  )
}
