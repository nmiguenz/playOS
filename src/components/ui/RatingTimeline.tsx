import { RatingBadge } from '@/components/ui/RatingBadge'
import { ratingColor } from '@/components/ui/rating'

export interface RatingPoint {
  date: string // YYYY-MM-DD
  rating: number // 1–5
}

interface Props {
  points: RatingPoint[]
  title?: string
  min?: number
  max?: number
}

function ddmm(date: string): string {
  const d = new Date(date + 'T12:00:00')
  if (isNaN(d.getTime())) return ''
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Evolución de rating estilo SofaScore: cabecera con la nota promedio (badge de
// color), línea de promedio de punta a punta, y una badge por partido coloreada
// según la nota, ubicada en altura según su valor, con la fecha arriba.
export function RatingTimeline({ points, title = 'Nota promedio', min = 1, max = 5 }: Props) {
  const avg = points.length > 0 ? points.reduce((s, p) => s + p.rating, 0) / points.length : null

  return (
    <div>
      {/* Cabecera con la nota promedio */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-fg-muted text-sm font-medium">{title}</span>
        <RatingBadge value={avg} size="lg" />
      </div>

      {points.length === 0 ? (
        <p className="text-fg-muted text-xs">Sin valoraciones aún.</p>
      ) : (
        <Chart points={points} avg={avg!} min={min} max={max} />
      )}
    </div>
  )
}

function Chart({ points, avg, min, max }: { points: RatingPoint[]; avg: number; min: number; max: number }) {
  const H = 130
  const PAD_TOP = 30 // espacio para la fecha + badge superior
  const PAD_BOTTOM = 22 // espacio para badge inferior
  const range = Math.max(0.001, max - min)
  const y = (v: number) => {
    const t = (Math.min(max, Math.max(min, v)) - min) / range // 0 abajo, 1 arriba
    return PAD_TOP + (1 - t) * (H - PAD_TOP - PAD_BOTTOM)
  }
  const avgY = y(avg)
  const n = points.length
  // Columnas iguales a lo ancho: centro de cada columna en %
  const cx = (i: number) => ((i + 0.5) / n) * 100
  // Scroll horizontal solo si hay muchas fechas
  const MIN_COL = 56
  const minWidth = n * MIN_COL

  return (
    <div className="overflow-x-auto">
      <div className="relative" style={{ height: H, minWidth }}>
        {/* Línea de promedio de punta a punta */}
        <div className="absolute left-0 right-0 border-t-2 border-accent/70" style={{ top: avgY }} />

        {points.map((p, i) => {
          const left = `${cx(i)}%`
          const py = y(p.rating)
          const above = p.rating >= avg
          return (
            <div key={i} className="absolute" style={{ left, top: 0, height: H, transform: 'translateX(-50%)' }}>
              {/* Fecha arriba */}
              <span className="tabular absolute -translate-x-1/2 top-0 text-fg-muted text-[9px] whitespace-nowrap" style={{ left: 0 }}>
                {ddmm(p.date)}
              </span>
              {/* Conector badge ↔ línea de promedio */}
              <div
                className="absolute w-px bg-surface-2"
                style={{ left: 0, top: Math.min(py, avgY), height: Math.abs(py - avgY) }}
              />
              {/* Dot sobre la línea de promedio */}
              <span className="absolute w-1.5 h-1.5 rounded-full bg-surface-2 -translate-x-1/2 -translate-y-1/2" style={{ left: 0, top: avgY }} />
              {/* Badge de la nota (arriba o abajo de la línea) */}
              <span
                className={`tabular absolute -translate-x-1/2 text-2xs font-bold text-white rounded px-1.5 py-0.5 ${ratingColor(p.rating)}`}
                style={{ left: 0, top: above ? py - 22 : py + 6 }}
              >
                {p.rating.toFixed(1)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
