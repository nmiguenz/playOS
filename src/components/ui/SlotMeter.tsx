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
  /**
   * Sobre la placa. Los tokens de tema no sirven ahí: `text-fg` es oscuro en el
   * tema claro y desaparecería sobre el verde noche.
   */
  onSlab?: boolean
  className?: string
}

// Con planteles muy grandes las marcas se vuelven ilegibles; ahí se pasa a barra.
const MAX_TICKS = 24

export function SlotMeter({ confirmed, waitlist = 0, total, caption = true, onSlab = false, className = '' }: Props) {
  const slots = Math.max(total, 0)
  const full = Math.min(confirmed, slots)
  const waiting = Math.min(waitlist, Math.max(slots - full, 0))
  const dense = slots > MAX_TICKS

  const cFull = onSlab ? 'bg-slab-accent' : 'bg-accent'
  const cWait = onSlab ? 'border-slab-accent/70' : 'border-accent/60'
  const cFree = onSlab ? 'bg-on-slab/20' : 'bg-track'
  const cText = onSlab ? 'text-on-slab/70' : 'text-fg-muted'
  const cNum = onSlab ? 'text-on-slab' : 'text-fg'

  return (
    <div className={className}>
      {dense ? (
        <div className={`h-1.5 rounded-full overflow-hidden flex ${cFree}`}>
          <div className={`h-full ${cFull}`} style={{ width: `${(full / slots) * 100}%` }} />
          <div className={`h-full ${cFull} opacity-35`} style={{ width: `${(waiting / slots) * 100}%` }} />
        </div>
      ) : (
        <div className="flex items-end gap-[3px]" aria-hidden="true">
          {Array.from({ length: slots }, (_, i) => {
            const state = i < full ? 'full' : i < full + waiting ? 'waiting' : 'free'
            return (
              <span
                key={i}
                className={
                  state === 'full' ? `h-4 w-[3px] rounded-[1px] ${cFull}`
                  : state === 'waiting' ? `h-4 w-[3px] rounded-[1px] bg-transparent border ${cWait}`
                  : `h-4 w-[3px] rounded-[1px] ${cFree}`
                }
              />
            )
          })}
        </div>
      )}

      {caption && (
        <p className={`mt-1.5 text-2xs ${cText}`}>
          <span className={`tabular font-semibold ${cNum}`}>{full}</span>
          <span> de </span>
          <span className="tabular">{slots}</span>
          {waiting > 0 && <span> · {waiting} en espera</span>}
        </p>
      )}
    </div>
  )
}
