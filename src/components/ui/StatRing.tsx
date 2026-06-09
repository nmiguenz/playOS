// Anillo (donut) para mostrar un porcentaje 0–100 con el valor al centro.
export function StatRing({
  pct,
  label,
  color = '#10b981',
  size = 92,
}: {
  pct: number | null
  label: string
  color?: string
  size?: number
}) {
  const r = 40
  const c = 2 * Math.PI * r
  const v = pct != null ? Math.min(100, Math.max(0, pct)) : 0
  const off = c - (v / 100) * c
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 100 100" style={{ width: size, height: size }} className="-rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#1f2937" strokeWidth="9" />
        {pct != null && (
          <circle
            cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={off}
          />
        )}
        <text x="50" y="50" textAnchor="middle" dominantBaseline="central" className="rotate-90 fill-white" style={{ fontSize: 20, fontWeight: 700, transformOrigin: 'center' }}>
          {pct != null ? `${Math.round(pct)}%` : '—'}
        </text>
      </svg>
      <span className="text-gray-500 text-xs -mt-1">{label}</span>
    </div>
  )
}
