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

  const pos = (m: number) => (Math.min(total, Math.max(0, m)) / total) * 100

  return (
    <div>
      <p className="text-gray-500 text-xs font-medium mb-2">Línea de tiempo de goles</p>
      <div className="relative h-24 bg-gray-900 rounded-xl">
        <span className="absolute top-1.5 left-3 text-blue-400 text-[10px] font-semibold">{teamAName}</span>
        <span className="absolute top-1.5 right-3 text-orange-400 text-[10px] font-semibold">{teamBName}</span>

        {/* Zona del eje: 0' y total' flanquean la línea, en la misma fila */}
        <div className="absolute left-0 right-0 top-6 bottom-1">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-500 text-[10px] font-medium">0&apos;</span>
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 text-[10px] font-medium">{total}&apos;</span>

          {/* Track de la línea + goles (entre los dos labels) */}
          <div className="absolute left-8 right-8 top-0 bottom-0">
            <div className="absolute left-0 right-0 top-1/2 h-px bg-white/20" />
            {withMin.map((g, i) => {
              const left = `${pos(g.minute!)}%`
              if (g.team === 'A') {
                return (
                  <div key={i} className="absolute -translate-x-1/2 flex flex-col items-center" style={{ left, bottom: '50%' }}>
                    <span className="text-[9px] text-blue-300 leading-none mb-0.5">{g.minute}&apos;</span>
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-blue-300 mb-0.5" />
                  </div>
                )
              }
              return (
                <div key={i} className="absolute -translate-x-1/2 flex flex-col items-center" style={{ left, top: '50%' }}>
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500 border border-orange-300 mt-0.5" />
                  <span className="text-[9px] text-orange-300 leading-none mt-0.5">{g.minute}&apos;</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
