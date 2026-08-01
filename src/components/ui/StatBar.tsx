interface Props {
  label: string
  /** Lo que se lee: "4.7", "92%". */
  value: string
  /** Sufijo apagado: "/ 5". */
  of?: string
  /** 0 a 1. */
  ratio: number
}

/**
 * Un dato con barra.
 *
 * REGLA: **una barra promete un techo**. Solo va acá lo que tiene un máximo
 * real —una valoración sobre 5, una asistencia sobre 100%—. "24 partidos" no
 * es una fracción de nada y por eso va en tarjeta, no en barra.
 */
export function StatBar({ label, value, of, ratio }: Props) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1">
      <span className="text-2xs uppercase tracking-wide font-semibold text-fg-muted">{label}</span>
      <span className="tabular text-sm font-bold text-fg">
        {value}
        {of && <span className="text-fg-muted font-normal text-xs"> {of}</span>}
      </span>
      <span className="col-span-2 h-1.5 rounded-full bg-track overflow-hidden">
        <span className="block h-full bg-accent" style={{ width: `${pct}%` }} />
      </span>
    </div>
  )
}
