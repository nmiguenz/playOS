import { Goal, CircleCheck, ClipboardList, type LucideIcon } from 'lucide-react'
import { SectionLabel } from '@/components/ui/Card'
import type { BadgeType } from '@/types/app.types'

interface Badge {
  id: string
  badge_type: BadgeType
}

interface BadgeListProps {
  badges: Badge[]
}

const BADGE_META: Record<BadgeType, { Icon: LucideIcon; label: string }> = {
  regular_player: { Icon: Goal, label: 'Jugador regular' },
  always_present: { Icon: CircleCheck, label: 'Siempre presente' },
  recurring_organizer: { Icon: ClipboardList, label: 'Organizador habitual' },
}

export function BadgeList({ badges }: BadgeListProps) {
  if (badges.length === 0) return null

  return (
    <div>
      <SectionLabel className="mb-2">Insignias</SectionLabel>
      <div className="flex flex-wrap gap-2">
        {badges.map(b => {
          const { Icon, label } = BADGE_META[b.badge_type]
          return (
            <div
              key={b.id}
              className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5"
            >
              <Icon size={14} className="text-accent shrink-0" />
              <span className="text-xs font-medium text-fg">{label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
