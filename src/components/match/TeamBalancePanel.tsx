import type { BalanceSummary } from '@/utils/teamBalance'

interface Props {
  summary: BalanceSummary
  teamAName: string
  teamBName: string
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

function balanceTone(pct: number) {
  if (pct >= 90) return { text: 'text-emerald-300', bar: 'bg-emerald-500', label: 'Muy parejos' }
  if (pct >= 75) return { text: 'text-lime-300', bar: 'bg-lime-500', label: 'Parejos' }
  if (pct >= 55) return { text: 'text-yellow-300', bar: 'bg-yellow-500', label: 'Algo desparejos' }
  return { text: 'text-orange-300', bar: 'bg-orange-500', label: 'Desparejos' }
}

export function TeamBalancePanel({ summary, teamAName, teamBName, composition, note }: Props) {
  if (summary.byMetric.length === 0) return null
  const tone = balanceTone(summary.balancePct)

  return (
    <div className="bg-white/4 border border-white/8 rounded-xl p-3 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-white text-sm font-semibold">⚖️ Balance de equipos</h4>
        <span className={`text-sm font-bold ${tone.text}`}>{summary.balancePct}%</span>
      </div>

      {/* Barra de equilibrio general */}
      <div>
        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
          <div className={`h-full ${tone.bar} rounded-full transition-all`} style={{ width: `${summary.balancePct}%` }} />
        </div>
        <p className="text-gray-500 text-[11px] mt-1">{tone.label}</p>
      </div>

      {/* Comparativa por métrica: la barra se llena hacia el equipo más fuerte */}
      <div className="space-y-2">
        {summary.byMetric.map(m => {
          const total = m.a + m.b
          const pctA = total > 0 ? (m.a / total) * 100 : 50
          return (
            <div key={m.key}>
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <span className="text-sky-300 font-medium tabular-nums">{Math.round(m.a * 100)}</span>
                <span className="text-gray-400">{m.label}</span>
                <span className="text-rose-300 font-medium tabular-nums">{Math.round(m.b * 100)}</span>
              </div>
              <div className="h-1.5 rounded-full bg-rose-500/40 overflow-hidden">
                <div className="h-full bg-sky-500/70" style={{ width: `${pctA}%` }} />
              </div>
            </div>
          )
        })}
      </div>

      {composition && (
        <div className="grid grid-cols-2 gap-2 pt-1">
          {([['a', teamAName, 'text-sky-300'], ['b', teamBName, 'text-rose-300']] as const).map(([side, name, color]) => (
            <div key={side} className="bg-white/4 rounded-lg p-2">
              <p className={`text-[11px] font-semibold truncate ${color}`}>{name}</p>
              <p className="text-gray-400 text-[11px] mt-0.5">
                {POS_LABEL.map(([key, label]) => `${label} ${composition[side][key] ?? 0}`).join(' · ')}
              </p>
            </div>
          ))}
        </div>
      )}

      <p className="text-gray-500 text-[10px] leading-snug">
        {note ?? 'Calculado con valoración, puntos, goles, resultados y asistencia del historial del evento.'}
      </p>
    </div>
  )
}
