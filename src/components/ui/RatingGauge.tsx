import { ratingColor } from '@/components/ui/RatingBadge'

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
  const color = value != null ? ratingColor(value).replace('bg-', '') : 'gray-600'
  // Mapear clases tailwind a hex para el stroke
  const hex: Record<string, string> = {
    'emerald-500': '#10b981', 'green-600': '#16a34a', 'yellow-600': '#ca8a04', 'orange-600': '#ea580c', 'gray-600': '#4b5563',
  }
  const stroke = hex[color] ?? '#4b5563'

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 112 70" className="w-28">
        <path d={arc(a0, 0)} fill="none" stroke="#1f2937" strokeWidth="9" strokeLinecap="round" />
        {value != null && <path d={arc(a0, a1)} fill="none" stroke={stroke} strokeWidth="9" strokeLinecap="round" />}
        <text x="56" y="52" textAnchor="middle" className="fill-white" style={{ fontSize: 20, fontWeight: 700 }}>
          {value != null ? value.toFixed(1) : '—'}
        </text>
      </svg>
      <span className="text-gray-500 text-xs -mt-1">{label}</span>
    </div>
  )
}
