import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'

/**
 * La fecha de un `Date` en la zona del dispositivo, como "2026-07-31".
 *
 * Va siempre que haya que comparar contra `match_date`, que es hora de pared de
 * donde se juega. `toISOString().slice(0, 10)` devuelve la fecha **UTC**, que en
 * Argentina se adelanta un día a partir de las 21:00: un partido de hoy a las
 * 22:00 quedaba con `match_date < today` y la app lo daba por pasado una hora
 * antes de jugarse — desaparecía de "Próximos" y salía como "¿Se jugó?".
 *
 * Ojo: esto es para fechas sueltas. Para instantes (`started_at`, `finished_at`,
 * `read_at`) va `toISOString()` completo, que es lo correcto: son `timestamptz`
 * y no dependen de ninguna zona.
 */
export function isoDate(d: Date = new Date()): string {
  return format(d, 'yyyy-MM-dd')
}

export function formatMatchDate(dateStr: string): string {
  return format(parseISO(dateStr), "EEEE d 'de' MMMM", { locale: es })
}

export function formatTime(timeStr: string): string {
  const [hours, minutes] = timeStr.split(':')
  return `${hours}:${minutes}`
}

export function formatElapsedTime(startedAt: string): string {
  const elapsed = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)
  const minutes = Math.floor(elapsed / 60)
  const seconds = elapsed % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatCommitmentRatio(ratio: number): string {
  return `${Math.round(ratio * 100)}%`
}

// Duración jugada en formato MM:SS (o H:MM:SS si supera la hora).
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(sec).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function calcNextEventDate(dayOfWeek: number, fromDateStr?: string): string {
  const today = isoDate()
  // Use the later of fromDate and today so we never suggest a past date
  const anchor = fromDateStr && fromDateStr > today ? fromDateStr : today
  const base = new Date(anchor + 'T12:00:00')
  base.setDate(base.getDate() + 1)
  while (base.getDay() !== dayOfWeek) base.setDate(base.getDate() + 1)
  return isoDate(base)
}

export function formatPosition(position: string): string {
  const map: Record<string, string> = {
    goalkeeper: 'Arquero',
    defender: 'Defensor',
    midfielder: 'Mediocampista',
    forward: 'Delantero',
  }
  return map[position] ?? position
}

// Abreviatura de posición en español (para chips de composición).
export function positionAbbr(position: string): string {
  const map: Record<string, string> = {
    goalkeeper: 'ARQ',
    defender: 'DEF',
    midfielder: 'MED',
    forward: 'DEL',
  }
  return map[position] ?? position
}
