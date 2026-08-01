import { Bib } from '@/components/ui/Bib'
import type { BibPair } from '@/utils/bibs'

interface GoalLite { team: 'A' | 'B'; minute: number | null }

interface Props {
  goals: GoalLite[]
  totalMin: number
  teamAName: string
  teamBName: string
  /** Los colores del trazo salen de las pecheras del partido. */
  bibs: BibPair
}

export function ScoreEvolution({ goals, totalMin, teamAName, teamBName, bibs }: Props) {
  const total = Math.max(1, totalMin)
  const scoreA = goals.filter(g => g.team === 'A').length
  const scoreB = goals.filter(g => g.team === 'B').length
  const maxScore = Math.max(1, scoreA, scoreB)

  const W = 100, H = 40
  const x = (m: number) => Math.min(W, (m / total) * W)
  const y = (c: number) => H - (c / maxScore) * (H - 2)

  const stepPath = (team: 'A' | 'B') => {
    const mins = goals.filter(g => g.team === team && g.minute != null).map(g => g.minute!).sort((a, b) => a - b)
    let count = 0
    let d = `M 0 ${y(0).toFixed(1)}`
    for (const m of mins) {
      d += ` L ${x(m).toFixed(1)} ${y(count).toFixed(1)}`
      count++
      d += ` L ${x(m).toFixed(1)} ${y(count).toFixed(1)}`
    }
    d += ` L ${W} ${y(count).toFixed(1)}`
    return d
  }

  if (scoreA === 0 && scoreB === 0) return null

  return (
    <div>
      <p className="text-fg-muted text-xs font-medium mb-2">Evolución del marcador</p>
      <div className="bg-surface rounded-xl p-3">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-20">
          <path d={stepPath('A')} fill="none" stroke={bibs.a.color} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
          <path d={stepPath('B')} fill="none" stroke={bibs.b.color} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
        </svg>
        {/* El color va en la marca, no en el texto: así el nombre se lee en los dos temas. */}
        <div className="flex justify-between mt-1.5 text-2xs text-fg">
          <span className="flex items-center gap-1 font-medium"><Bib bib={bibs.a} size="xs" />{teamAName} {scoreA}</span>
          <span className="flex items-center gap-1 font-medium">{teamBName} {scoreB}<Bib bib={bibs.b} size="xs" /></span>
        </div>
      </div>
    </div>
  )
}
