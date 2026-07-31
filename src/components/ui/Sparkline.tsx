import { ratingColor } from '@/components/ui/RatingBadge'

interface Props {
  // Serie de valores (ej. ratings 1–5 por fecha, en orden cronológico).
  values: number[]
  min?: number
  max?: number
  /** Color de la línea: una variable CSS, para que siga al tema. */
  color?: string
}

// Mini gráfico de línea (SVG) para mostrar la evolución de un valor.
// Si hay menos de 2 puntos, el componente que lo usa debe mostrar otra cosa.
export function Sparkline({ values, min = 1, max = 5, color = 'var(--pos-accent)' }: Props) {
  if (values.length < 2) return null
  const W = 100, H = 32
  const range = Math.max(0.001, max - min)
  const x = (i: number) => (i / (values.length - 1)) * W
  const y = (v: number) => H - ((Math.min(max, Math.max(min, v)) - min) / range) * (H - 4) - 2
  const d = values.map((v, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  const last = values[values.length - 1]

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-12">
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(last)} r="2.2" fill={color} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

// Cinta de badges con los últimos ratings (fallback cuando hay pocos puntos).
export function RatingRibbon({ values }: { values: number[] }) {
  if (values.length === 0) return null
  return (
    <div className="flex items-center gap-1.5">
      {values.map((v, i) => (
        <span
          key={i}
          className={`tabular text-2xs font-bold text-white rounded px-1.5 py-0.5 ${ratingColor(v)}`}
        >
          {v.toFixed(1)}
        </span>
      ))}
    </div>
  )
}
