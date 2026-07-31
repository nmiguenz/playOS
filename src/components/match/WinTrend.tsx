interface GoalLite { team: 'A' | 'B'; minute: number | null }

interface Props {
  goals: GoalLite[]
  scoreA: number
  scoreB: number
  elapsedMin: number
  totalMin: number
  teamAName: string
  teamBName: string
}

// 3-way outcome probability. A lead grows more decisive as time runs out, and the
// draw chance fades the longer the match goes and the bigger the gap.
function probs(diff: number, elapsed: number, total: number) {
  const t = Math.min(1, total > 0 ? elapsed / total : 0)
  const w = 0.6 * (0.9 + 2.1 * t)
  const sA = Math.exp(diff * w)
  const sB = Math.exp(-diff * w)
  const sD = Math.exp(-Math.abs(diff) * w) * Math.max(0.1, 1.1 - t)
  const sum = sA + sB + sD
  return { pA: sA / sum, pB: sB / sum, pD: sD / sum }
}

export function WinTrend({ goals, scoreA, scoreB, elapsedMin, totalMin, teamAName, teamBName }: Props) {
  const total = Math.max(1, totalMin)
  const now = Math.min(total, Math.max(elapsedMin, 0))

  // Probability-of-A-winning trajectory across the match
  const sorted = [...goals].filter(g => g.minute != null).sort((a, b) => (a.minute! - b.minute!))
  const pts: { m: number; p: number }[] = [{ m: 0, p: probs(0, 0, total).pA }]
  let a = 0, b = 0
  for (const g of sorted) {
    if (g.team === 'A') a++; else b++
    const m = Math.min(total, g.minute!)
    pts.push({ m, p: probs(a - b, m, total).pA })
  }
  pts.push({ m: now, p: probs(scoreA - scoreB, now, total).pA })

  const W = 100, H = 36
  const x = (m: number) => (m / total) * W
  const y = (p: number) => (1 - p) * H
  const line = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${x(pt.m).toFixed(1)} ${y(pt.p).toFixed(1)}`).join(' ')

  const cur = probs(scoreA - scoreB, now, total)
  const pct = (v: number) => Math.round(v * 100)

  return (
    <div className="rounded-card border border-border bg-surface p-4 space-y-3">
      <p className="text-2xs uppercase tracking-wider font-semibold text-fg-muted">
        Probabilidad de ganar · según el tiempo restante
      </p>

      {/* Trajectory of A's win probability */}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-16">
        <defs>
          <linearGradient id="wt-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--pos-team-a)" stopOpacity="0.35" />
            <stop offset="50%" stopColor="var(--pos-fg-muted)" stopOpacity="0.05" />
            <stop offset="100%" stopColor="var(--pos-team-b)" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="var(--pos-fg-muted)" strokeWidth="0.4" strokeDasharray="2 2" />
        <path d={`${line} L ${x(now).toFixed(1)} ${H} L 0 ${H} Z`} fill="url(#wt-fill)" />
        <path d={line} fill="none" stroke="var(--pos-fg)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>

      {/* Current 3-way outcome bar */}
      <div className="flex h-2.5 rounded-full overflow-hidden">
        <div className="bg-team-a" style={{ width: `${pct(cur.pA)}%` }} />
        <div className="bg-fg-muted" style={{ width: `${pct(cur.pD)}%` }} />
        <div className="bg-team-b" style={{ width: `${pct(cur.pB)}%` }} />
      </div>
      <div className="flex justify-between text-xs">
        <span className="text-team-a font-medium">{teamAName} {pct(cur.pA)}%</span>
        <span className="text-fg-muted">Empate {pct(cur.pD)}%</span>
        <span className="text-team-b font-medium">{teamBName} {pct(cur.pB)}%</span>
      </div>
    </div>
  )
}
