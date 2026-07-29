/**
 * El marcador de cupos.
 *
 * Una marca vertical por cada lugar real del partido, como los renglones de una
 * planilla de equipo. Cada marca ES una persona, no un porcentaje: llena = va,
 * contorno = en espera, hairline = libre. En el fútbol amateur el problema
 * concreto es si se llegan a juntar los cupos, así que la app lo muestra tal
 * cual, contado.
 */
interface Props {
  confirmed: number
  waitlist?: number
  total: number
  /** Muestra la línea "10 de 14" debajo. */
  caption?: boolean
  className?: string
}

// Con planteles muy grandes las marcas se vuelven ilegibles; ahí se pasa a barra.
const MAX_TICKS = 24

export function SlotMeter({ confirmed, waitlist = 0, total, caption = true, className = '' }: Props) {
  const slots = Math.max(total, 0)
  const full = Math.min(confirmed, slots)
  const waiting = Math.min(waitlist, Math.max(slots - full, 0))
  const dense = slots > MAX_TICKS

  return (
    <div className={className}>
      {dense ? (
        <div className="h-1.5 rounded-full bg-track overflow-hidden flex">
          <div className="h-full bg-accent" style={{ width: `${(full / slots) * 100}%` }} />
          <div className="h-full bg-accent/35" style={{ width: `${(waiting / slots) * 100}%` }} />
        </div>
      ) : (
        <div className="flex items-end gap-[3px]" aria-hidden="true">
          {Array.from({ length: slots }, (_, i) => {
            const state = i < full ? 'full' : i < full + waiting ? 'waiting' : 'free'
            return (
              <span
                key={i}
                className={
                  state === 'full' ? 'h-4 w-[3px] rounded-[1px] bg-accent'
                  : state === 'waiting' ? 'h-4 w-[3px] rounded-[1px] bg-transparent border border-accent/60'
                  : 'h-4 w-[3px] rounded-[1px] bg-track'
                }
              />
            )
          })}
        </div>
      )}

      {caption && (
        <p className="mt-1.5 text-2xs text-fg-muted">
          <span className="tabular text-fg font-semibold">{full}</span>
          <span> de </span>
          <span className="tabular">{slots}</span>
          {waiting > 0 && <span> · {waiting} en espera</span>}
        </p>
      )}
    </div>
  )
}
