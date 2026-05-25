import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'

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

export function calcNextEventDate(dayOfWeek: number, fromDateStr?: string): string {
  const today = new Date().toISOString().slice(0, 10)
  // Use the later of fromDate and today so we never suggest a past date
  const anchor = fromDateStr && fromDateStr > today ? fromDateStr : today
  const base = new Date(anchor + 'T12:00:00')
  base.setDate(base.getDate() + 1)
  while (base.getDay() !== dayOfWeek) base.setDate(base.getDate() + 1)
  return base.toISOString().slice(0, 10)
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
