import { Bib } from '@/components/ui/Bib'
import { bibPair } from '@/utils/bibs'
import { teamName } from '@/utils/formations'
import type { TeamNaming } from '@/utils/formations'
import type { Database } from '@/types/database.types'

type Goal = Database['public']['Tables']['goals']['Row']

interface Props {
  goals: Goal[]
  match: TeamNaming
  /** Cómo se llama el que convirtió. Lo resuelve la pantalla, que tiene el plantel. */
  scorerName: (g: Goal) => string
}

/**
 * La cronología del partido, como una línea de tiempo.
 *
 * Antes eran dos columnas —local a la izquierda, visitante a la derecha— y en
 * un celular quedaba media pantalla vacía en cada fila. Acá el minuto va a la
 * izquierda, el nodo en el medio y el nombre a la derecha, con una línea que
 * los une: se lee de arriba abajo como pasó.
 *
 * Adentro del nodo va el escudo de la pechera, no una pelota: así se ve de qué
 * equipo fue el gol sin tener que leer.
 */
export function GoalTimelineList({ goals, match, scorerName }: Props) {
  if (goals.length === 0) return null
  const bibs = bibPair(match)

  // Del más reciente al más viejo: lo último que pasó es lo que se busca.
  const ordered = [...goals].sort(
    (a, b) => (b.minute ?? 0) - (a.minute ?? 0) || (b.created_at > a.created_at ? 1 : -1),
  )

  return (
    <div className="relative flex flex-col gap-2.5">
      {/* La línea arranca y termina en el centro de los nodos de las puntas. */}
      <span
        className="absolute w-px bg-border"
        style={{ left: 'calc(2.25rem + 0.5rem + 13px)', top: 14, bottom: 14 }}
        aria-hidden="true"
      />
      {ordered.map(g => {
        const bib = g.team === 'A' ? bibs.a : bibs.b
        return (
          <div key={g.id} className="grid grid-cols-[2.25rem_28px_1fr] items-center gap-2">
            <span className="tabular text-xs font-bold text-accent text-right">
              {g.minute ?? 0}&apos;
            </span>
            <span className="relative z-10 h-7 w-7 rounded-full bg-canvas border border-border grid place-items-center">
              <Bib bib={bib} size="xs" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-fg truncate">{scorerName(g)}</span>
              <span className="block text-2xs text-fg-muted truncate">
                Gol · {teamName(g.team, match)}
              </span>
            </span>
          </div>
        )
      })}
    </div>
  )
}
