import { Bib } from '@/components/ui/Bib'
import type { BibPair } from '@/utils/bibs'

interface GoalLite { team: 'A' | 'B'; minute: number | null }

interface Props {
  goals: GoalLite[]
  totalMin: number
  teamAName: string
  teamBName: string
  /** Los puntos de gol llevan el color de la pechera del equipo. */
  bibs: BibPair
}

export function GoalTimeline({ goals, totalMin, teamAName, teamBName, bibs }: Props) {
  const total = Math.max(1, totalMin)
  const withMin = goals.filter(g => g.minute != null)
  if (withMin.length === 0) return null

  const pos = (m: number) => (Math.min(total, Math.max(0, m)) / total) * 100

  return (
    <div>
      <p className="text-fg-muted text-xs font-medium mb-2">Línea de tiempo de goles</p>
      <div className="relative h-24 bg-surface rounded-xl">
        {/* El color va en la marca, no en el texto del nombre. */}
        <span className="absolute top-1.5 left-3 flex items-center gap-1 text-2xs font-semibold text-fg">
          <Bib bib={bibs.a} size="xs" />{teamAName}
        </span>
        <span className="absolute top-1.5 right-3 flex items-center gap-1 text-2xs font-semibold text-fg">
          {teamBName}<Bib bib={bibs.b} size="xs" />
        </span>

        {/* Zona del eje: 0' y total' flanquean la línea, en la misma fila */}
        <div className="absolute left-0 right-0 top-6 bottom-1">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-fg-muted text-[10px] font-medium">0&apos;</span>
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted text-[10px] font-medium">{total}&apos;</span>

          {/* Track de la línea + goles (entre los dos labels) */}
          <div className="absolute left-8 right-8 top-0 bottom-0">
            <div className="absolute left-0 right-0 top-1/2 h-px bg-surface-2" />
            {withMin.map((g, i) => {
              const left = `${pos(g.minute!)}%`
              const bib = g.team === 'A' ? bibs.a : bibs.b
              const dot = (
                <span
                  className="w-2.5 h-2.5 rounded-full border border-black/25"
                  style={{ background: bib.color }}
                />
              )
              if (g.team === 'A') {
                return (
                  <div key={i} className="absolute -translate-x-1/2 flex flex-col items-center" style={{ left, bottom: '50%' }}>
                    <span className="text-[9px] text-fg-muted leading-none mb-0.5">{g.minute}&apos;</span>
                    <span className="mb-0.5">{dot}</span>
                  </div>
                )
              }
              return (
                <div key={i} className="absolute -translate-x-1/2 flex flex-col items-center" style={{ left, top: '50%' }}>
                  <span className="mt-0.5">{dot}</span>
                  <span className="text-[9px] text-fg-muted leading-none mt-0.5">{g.minute}&apos;</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
