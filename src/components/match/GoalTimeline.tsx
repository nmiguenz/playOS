interface GoalLite { team: 'A' | 'B'; minute: number | null }

interface Props {
  goals: GoalLite[]
  totalMin: number
  teamAName: string
  teamBName: string
}

export function GoalTimeline({ goals, totalMin, teamAName, teamBName }: Props) {
  const total = Math.max(1, totalMin)
  const withMin = goals.filter(g => g.minute != null)
  if (withMin.length === 0) return null

  const pos = (m: number) => Math.min(98, Math.max(2, (m / total) * 100))

  return (
    <div>
      <p className="text-gray-500 text-xs font-medium mb-2">Línea de tiempo de goles</p>
      <div className="relative h-20 bg-gray-900 rounded-xl px-2">
        <span className="absolute top-1 left-2 text-blue-400 text-[10px] font-semibold">{teamAName}</span>
        <span className="absolute bottom-1 left-2 text-orange-400 text-[10px] font-semibold">{teamBName}</span>
        <div className="absolute left-0 right-0 top-1/2 h-px bg-white/15" />
        {withMin.map((g, i) => {
          const left = `${pos(g.minute!)}%`
          if (g.team === 'A') {
            return (
              <div key={i} className="absolute -translate-x-1/2 flex flex-col items-center" style={{ left, top: '14%' }}>
                <span className="text-[9px] text-blue-300 leading-none mb-0.5">{g.minute}&apos;</span>
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-blue-300" />
              </div>
            )
          }
          return (
            <div key={i} className="absolute -translate-x-1/2 flex flex-col items-center" style={{ left, bottom: '14%' }}>
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 border border-orange-300" />
              <span className="text-[9px] text-orange-300 leading-none mt-0.5">{g.minute}&apos;</span>
            </div>
          )
        })}
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-600 text-[9px]">{total}&apos;</span>
      </div>
    </div>
  )
}
