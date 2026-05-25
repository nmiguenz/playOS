import type { BadgeType } from '@/types/app.types'

interface Badge {
  id: string
  badge_type: BadgeType
}

interface BadgeListProps {
  badges: Badge[]
}

const BADGE_META: Record<BadgeType, { icon: string; label: string }> = {
  regular_player:      { icon: '⚽', label: 'Jugador Regular' },
  always_present:      { icon: '✅', label: 'Siempre Presente' },
  recurring_organizer: { icon: '📋', label: 'Organizador Habitual' },
}

export function BadgeList({ badges }: BadgeListProps) {
  if (badges.length === 0) return null

  return (
    <div>
      <p className="text-gray-400 text-xs font-medium mb-2">INSIGNIAS</p>
      <div className="flex flex-wrap gap-2">
        {badges.map((b) => {
          const meta = BADGE_META[b.badge_type]
          return (
            <div
              key={b.id}
              className="flex items-center gap-1.5 bg-gray-900 rounded-full px-3 py-1.5 text-sm"
            >
              <span>{meta.icon}</span>
              <span className="text-white font-medium">{meta.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
