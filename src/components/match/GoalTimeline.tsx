import { Bib } from '@/components/ui/Bib'
import type { BibPair } from '@/utils/bibs'
import { keyMoments, orderedGoals, spreadPositions, type KeyMoment, type TimedGoal } from '@/utils/goalMoments'

interface Props {
  goals: TimedGoal[]
  totalMin: number
  teamAName: string
  teamBName: string
  /** Los puntos de gol llevan el color de la pechera del equipo. */
  bibs: BibPair
  /**
   * El resultado final, para no contar una historia falsa: si no coincide con
   * los goles cargados falta alguno, y los cambios de líder no se pueden saber.
   */
  finalA: number
  finalB: number
}

/**
 * Un punto por gol: arriba los de un equipo, abajo los del otro. Los minutos no
 * van en cada punto porque se pisaban (y ya están en la lista de goleadores);
 * solo llevan etiqueta los goles que cambiaron el partido.
 */
export function GoalTimeline({ goals, totalMin, teamAName, teamBName, bibs, finalA, finalB }: Props) {
  const ordered = orderedGoals(goals)
  if (ordered.length === 0) return null

  const total = Math.max(1, totalMin, ordered[ordered.length - 1].minute)
  const positions = spreadPositions(ordered.map(g => g.minute), total)

  const complete = finalA === ordered.filter(g => g.team === 'A').length
    && finalB === ordered.filter(g => g.team === 'B').length
  const moments = complete ? keyMoments(ordered) : []
  const momentAt = new Map(moments.map(m => [m.index, m]))
  const nameOf = (team: 'A' | 'B') => (team === 'A' ? teamAName : teamBName)

  return (
    <div>
      <p className="text-fg-muted text-xs font-medium mb-2">Línea de tiempo de goles</p>
      <div className="flex items-center gap-2" role="img" aria-label={`${ordered.length} goles. ${teamAName} arriba, ${teamBName} abajo.`}>
        <span className="tabular text-fg-muted text-2xs">0&apos;</span>
        <div className="relative flex-1 h-20 mx-2">
          <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
          {ordered.map((g, i) => {
            const moment = momentAt.get(i)
            const up = g.team === 'A'
            return (
              <div
                key={i}
                data-goal={g.team}
                className={`absolute -translate-x-1/2 flex items-center gap-0.5 ${up ? 'bottom-1/2 flex-col-reverse pb-1' : 'top-1/2 flex-col pt-1'}`}
                style={{ left: `${positions[i]}%` }}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full border border-black/25 ${moment ? 'ring-2 ring-fg ring-offset-1 ring-offset-surface' : ''}`}
                  style={{ background: (up ? bibs.a : bibs.b).color }}
                />
                {moment && (
                  <span data-moment className="tabular text-2xs font-bold text-fg leading-none whitespace-nowrap py-0.5">
                    {moment.a}-{moment.b}
                  </span>
                )}
              </div>
            )
          })}
        </div>
        <span className="tabular text-fg-muted text-2xs">{total}&apos;</span>
      </div>

      {/* El color va en la marca, no en el texto del nombre. */}
      <div className="flex justify-between mt-1 text-2xs font-medium text-fg">
        <span className="flex items-center gap-1"><Bib bib={bibs.a} size="xs" />{teamAName}</span>
        <span className="flex items-center gap-1">{teamBName}<Bib bib={bibs.b} size="xs" /></span>
      </div>

      {moments.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {moments.map(m => (
            <li key={m.index} className="flex items-baseline gap-2 text-xs text-fg">
              <span className="tabular text-fg-muted w-7 shrink-0 text-right">{m.minute}&apos;</span>
              <span className={m.kind === 'lead' ? '' : 'font-semibold'}>{momentText(m, nameOf(m.team))}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Los marcadores van siempre en el mismo orden que el resultado de arriba. */
function momentText(m: KeyMoment, name: string): string {
  const score = `${m.a}-${m.b}`
  if (m.kind === 'comeback') return `Remontada de ${name}: del ${m.from!.a}-${m.from!.b} al ${score}`
  if (m.kind === 'level') return `${name} lo empató: del ${m.from!.a}-${m.from!.b} al ${score}`
  return `${name} pasó al frente: ${score}`
}
