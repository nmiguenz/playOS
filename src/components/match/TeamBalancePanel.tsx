import { Bib } from '@/components/ui/Bib'
import type { BibPair } from '@/utils/bibs'
import type { BalanceSummary } from '@/utils/teamBalance'

interface Props {
  summary: BalanceSummary
  teamAName: string
  teamBName: string
  /** Los colores de las barras salen de las pecheras del partido. */
  bibs: BibPair
  // Composición de posiciones por equipo (ARQ/DEF/MED/DEL)
  composition?: { a: Record<string, number>; b: Record<string, number> }
  // Texto opcional bajo el título (ej: "Previa — se reacomoda al confirmar")
  note?: string
}

const POS_LABEL: [string, string][] = [
  ['goalkeeper', 'ARQ'],
  ['defender', 'DEF'],
  ['midfielder', 'MED'],
  ['forward', 'DEL'],
]

// La escala de valoración ya existe para esto: alto, bueno, medio, bajo.
function balanceTone(pct: number) {
  if (pct >= 90) return { text: 'text-rating-high', bar: 'bg-rating-high', label: 'Muy parejos' }
  if (pct >= 75) return { text: 'text-rating-good', bar: 'bg-rating-good', label: 'Parejos' }
  if (pct >= 55) return { text: 'text-rating-mid', bar: 'bg-rating-mid', label: 'Algo desparejos' }
  return { text: 'text-rating-low', bar: 'bg-rating-low', label: 'Desparejos' }
}

export function TeamBalancePanel({ summary, teamAName, teamBName, bibs, composition, note }: Props) {
  if (summary.byMetric.length === 0) return null
  const tone = balanceTone(summary.balancePct)

  return (
    <div className="bg-surface-2 border border-border rounded-xl p-3 space-y-3">
      {/* El título dice el criterio: sin esto el % es un número sin origen. */}
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-fg text-sm font-semibold">Equipos armados por posición y rendimiento</h4>
        <span className={`tabular text-sm font-bold shrink-0 ${tone.text}`}>{summary.balancePct}%</span>
      </div>

      {/* Barra de equilibrio general. Va en barra porque su techo es real: 100 = idénticos. */}
      <div>
        <div className="h-2 rounded-full bg-track overflow-hidden">
          <div className={`h-full ${tone.bar} rounded-full transition-all`} style={{ width: `${summary.balancePct}%` }} />
        </div>
        <p className="text-fg-muted text-2xs mt-1">Balance: {tone.label.toLowerCase()}</p>
      </div>

      {/* Comparativa por métrica: la barra se llena hacia el equipo más fuerte.
          El color va en la barra, que es la marca; los números en text-fg. */}
      <div className="space-y-2">
        {summary.byMetric.map(m => {
          const total = m.a + m.b
          const pctA = total > 0 ? (m.a / total) * 100 : 50
          return (
            <div key={m.key}>
              <div className="flex items-center justify-between text-2xs mb-0.5">
                <span className="tabular text-fg font-medium">{Math.round(m.a * 100)}</span>
                <span className="text-fg-muted">{m.label}</span>
                <span className="tabular text-fg font-medium">{Math.round(m.b * 100)}</span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: bibs.b.color }}>
                <div className="h-full" style={{ width: `${pctA}%`, background: bibs.a.color }} />
              </div>
            </div>
          )
        })}
      </div>

      {composition && (
        <div className="grid grid-cols-2 gap-2 pt-1">
          {([['a', teamAName, bibs.a], ['b', teamBName, bibs.b]] as const).map(([side, name, bib]) => (
            <div key={side} className="bg-surface rounded-lg p-2">
              <p className="flex items-center gap-1 text-2xs font-semibold text-fg">
                <Bib bib={bib} size="xs" />
                <span className="truncate">{name}</span>
              </p>
              <p className="tabular text-fg-muted text-2xs mt-0.5">
                {POS_LABEL.map(([key, label]) => `${label} ${composition[side][key] ?? 0}`).join(' · ')}
              </p>
            </div>
          ))}
        </div>
      )}

      <p className="text-fg-muted text-2xs leading-snug">
        {note ?? 'Calculado con valoración, puntos, goles, resultados y asistencia del historial del evento.'}
      </p>
    </div>
  )
}
