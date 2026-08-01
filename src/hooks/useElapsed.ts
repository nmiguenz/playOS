import { useEffect, useState } from 'react'

export interface Elapsed {
  /** El "ahora" del último tick, en ms. Sirve para vencer cosas sin timers propios. */
  now: number
  /** Hay marca de inicio y el reloj corre. Con esto en false no hay tiempo que mostrar. */
  running: boolean
  /** Segundos desde el arranque. 0 si el partido no tiene marca de inicio. */
  seconds: number
  /** Minuto del partido: el número que se le pone a un gol. */
  minutes: number
  /** "28:14". null si no hay `started_at`: mejor no mostrar reloj que mostrar uno inventado. */
  mmss: string | null
  /** Pasó la duración estimada del partido. */
  isOvertime: boolean
  /** "05:20" de alargue, o null si todavía no lo hay. */
  overMmss: string | null
}

const pad = (n: number) => String(n).padStart(2, '0')
const mmssOf = (s: number) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`

/**
 * El reloj de un partido en juego.
 *
 * Vive acá y no en cada pantalla porque la regla del alargue —pasarse de la
 * duración estimada— la usan la Home y la pantalla del partido, y con una copia
 * en cada una el mismo partido podía verse en tiempo de un lado y en adicional
 * del otro.
 *
 * Devuelve `now` además del tiempo transcurrido para que quien lo use pueda
 * vencer cosas (un gol que se muestra un minuto) sin montar su propio timer y
 * sin llamar a Date.now() en el render, que no es puro.
 *
 * OJO CON DÓNDE SE MONTA: cambia estado UNA VEZ POR SEGUNDO. Va en el
 * componente más chico que muestre el reloj, nunca en una pantalla entera.
 */
export function useElapsed(startedAt: string | null, durationMinutes: number): Elapsed {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const startMs = startedAt ? new Date(startedAt).getTime() : null
  const valid = startMs != null && !Number.isNaN(startMs)

  const seconds = valid ? Math.max(0, Math.floor((now - startMs) / 1000)) : 0
  const over = Math.max(0, seconds - durationMinutes * 60)

  return {
    now,
    running: valid,
    seconds,
    minutes: Math.floor(seconds / 60),
    mmss: valid ? mmssOf(seconds) : null,
    isOvertime: valid && over > 0,
    overMmss: valid && over > 0 ? mmssOf(over) : null,
  }
}
