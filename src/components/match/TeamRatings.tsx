import { Bib } from '@/components/ui/Bib'
import type { Bib as BibData, BibPair } from '@/utils/bibs'

export interface TeamRatingEntry {
  id: string
  name: string
  photo: string | null
  initials: string
  avg: number
}

interface Props {
  teamAName: string
  teamBName: string
  teamA: TeamRatingEntry[] // sorted desc by avg
  teamB: TeamRatingEntry[]
  bibs: BibPair
}

function Column({ title, bib, entries }: { title: string; bib: BibData; entries: TeamRatingEntry[] }) {
  return (
    <div className="flex-1 min-w-0">
      {/* El color va en la marca, no en el texto. */}
      <p className="flex items-center gap-1 text-xs font-semibold mb-2 text-fg">
        <Bib bib={bib} size="xs" />
        <span className="truncate">{title}</span>
      </p>
      <div className="space-y-1.5">
        {entries.map((e) => (
          <div key={e.id} className="flex items-center gap-2">
            <span
              className="shrink-0 w-9 text-center text-xs font-bold rounded-md py-0.5 text-fg"
              style={{ background: `color-mix(in srgb, ${bib.color} 22%, transparent)` }}
            >
              {e.avg.toFixed(1)}
            </span>
            <div className="w-6 h-6 rounded-full overflow-hidden bg-surface-2 flex items-center justify-center shrink-0">
              {e.photo
                ? <img src={e.photo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                : <span className="text-fg text-[9px] font-bold">{e.initials}</span>}
            </div>
            <span className="text-fg text-xs truncate">{e.name}</span>
          </div>
        ))}
        {entries.length === 0 && <p className="text-fg-muted text-xs">—</p>}
      </div>
    </div>
  )
}

export function TeamRatings({ teamAName, teamBName, teamA, teamB, bibs }: Props) {
  if (teamA.length === 0 && teamB.length === 0) return null
  return (
    <div>
      <p className="text-fg-muted text-xs font-medium mb-3">Mejores de cada equipo</p>
      <div className="flex gap-4">
        <Column title={teamAName} bib={bibs.a} entries={teamA} />
        <div className="w-px bg-surface-2" />
        <Column title={teamBName} bib={bibs.b} entries={teamB} />
      </div>
    </div>
  )
}
