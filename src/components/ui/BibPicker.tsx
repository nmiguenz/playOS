import { Bib } from '@/components/ui/Bib'
import { BIBS, bibOf, type BibId } from '@/utils/bibs'

interface Props {
  valueA: string | null
  valueB: string | null
  onChange: (a: BibId, b: BibId) => void
}

/**
 * Las dos pecheras del evento.
 *
 * Se eligen de a una: primero la de un equipo, después la del otro. La que ya
 * está tomada del otro lado se muestra apagada y no se puede elegir — dos
 * equipos con la misma pechera es exactamente el problema que las pecheras
 * vienen a resolver.
 */
export function BibPicker({ valueA, valueB, onChange }: Props) {
  const a = bibOf(valueA, 'A')
  const b = bibOf(valueB, 'B')

  return (
    <div className="space-y-3 mt-1">
      <Row
        label="Un equipo"
        current={a.id}
        taken={b.id}
        onPick={id => onChange(id, b.id)}
      />
      <Row
        label="El otro"
        current={b.id}
        taken={a.id}
        onPick={id => onChange(a.id, id)}
      />
      <p className="text-2xs text-fg-muted leading-relaxed">
        Los equipos se van a llamar <b className="text-fg">{a.team}</b> y{' '}
        <b className="text-fg">{b.team}</b>, salvo que les pongas otro nombre en el partido.
      </p>
    </div>
  )
}

function Row({ label, current, taken, onPick }: {
  label: string
  current: BibId
  taken: BibId
  onPick: (id: BibId) => void
}) {
  return (
    <div>
      <p className="text-2xs text-fg-muted mb-1.5">{label}</p>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {BIBS.map(bib => {
          const isTaken = bib.id === taken
          const isCurrent = bib.id === current
          return (
            <button
              key={bib.id}
              type="button"
              disabled={isTaken}
              onClick={() => onPick(bib.id)}
              aria-label={bib.team}
              aria-pressed={isCurrent}
              className={`shrink-0 rounded-lg p-1.5 border transition-colors disabled:opacity-25 ${
                isCurrent ? 'border-accent bg-accent/10' : 'border-transparent hover:bg-surface-2'
              }`}
            >
              <Bib bib={bib} size="md" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
