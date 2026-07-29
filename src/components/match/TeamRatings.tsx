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
}

function Column({ title, color, entries }: { title: string; color: 'A' | 'B'; entries: TeamRatingEntry[] }) {
  const chip = color === 'A' ? 'bg-blue-500/20 text-team-a' : 'bg-orange-500/20 text-team-b'
  const dot = color === 'A' ? 'text-team-a' : 'text-team-b'
  return (
    <div className="flex-1 min-w-0">
      <p className={`text-xs font-semibold mb-2 truncate ${dot}`}>{title}</p>
      <div className="space-y-1.5">
        {entries.map((e) => (
          <div key={e.id} className="flex items-center gap-2">
            <span className={`shrink-0 w-9 text-center text-xs font-bold rounded-md py-0.5 ${chip}`}>{e.avg.toFixed(1)}</span>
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

export function TeamRatings({ teamAName, teamBName, teamA, teamB }: Props) {
  if (teamA.length === 0 && teamB.length === 0) return null
  return (
    <div>
      <p className="text-fg-muted text-xs font-medium mb-3">Mejores de cada equipo</p>
      <div className="flex gap-4">
        <Column title={teamAName} color="A" entries={teamA} />
        <div className="w-px bg-surface-2" />
        <Column title={teamBName} color="B" entries={teamB} />
      </div>
    </div>
  )
}
