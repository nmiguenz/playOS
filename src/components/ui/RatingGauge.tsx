import { ratingVar } from '@/components/ui/RatingBadge'

// Medidor semicircular de la nota promedio (escala 1–5).
export function RatingGauge({ value, label = 'Rating' }: { value: number | null; label?: string }) {
  const min = 1, max = 5
  const t = value != null ? (Math.min(max, Math.max(min, value)) - min) / (max - min) : 0
  // Semicírculo de 180°: ángulo de -90 (izq) a +90 (der)
  const R = 46, CX = 56, CY = 56
  const a0 = Math.PI // 180°
  const a1 = Math.PI - t * Math.PI // hacia 0°
  const arc = (from: number, to: number) => {
    const x1 = CX + R * Math.cos(from), y1 = CY - R * Math.sin(from)
    const x2 = CX + R * Math.cos(to), y2 = CY - R * Math.sin(to)
    const large = Math.abs(to - from) > Math.PI ? 1 : 0
    const sweep = to < from ? 1 : 0
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${R} ${R} 0 ${large} ${sweep} ${x2.toFixed(1)} ${y2.toFixed(1)}`
  }
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 112 70" className="w-28">
        <path d={arc(a0, 0)} fill="none" stroke="var(--pos-track)" strokeWidth="9" strokeLinecap="round" />
        {value != null && (
          <path d={arc(a0, a1)} fill="none" stroke={ratingVar(value)} strokeWidth="9" strokeLinecap="round" />
        )}
        <text
          x="56" y="52" textAnchor="middle"
          fill="var(--pos-fg)"
          style={{ fontSize: 20, fontWeight: 700, fontFamily: 'var(--font-mono)' }}
        >
          {value != null ? value.toFixed(1) : '—'}
        </text>
      </svg>
      <span className="text-xs text-fg-muted -mt-1">{label}</span>
    </div>
  )
}
