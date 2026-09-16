import { NEUTRAL_ATTENDANCE } from './attendance'

/**
 * El puesto de cada miembro en el ranking de asistencia del evento.
 *
 * Existe porque el número que ordena la convocatoria (la asistencia ajustada de
 * `utils/attendance`) no dice nada solo: "0.87" no se entiende, "puesto 3 de 26"
 * sí. Es el mismo dato, contado de forma que se pueda leer.
 *
 * OJO: el porcentaje que sale de acá es el ajustado, NO el crudo de partidos
 * jugados sobre comprometidos. Tiene que ser el ajustado porque es el que te
 * ordena: mostrar el crudo al lado del puesto los deja contradiciéndose (1 de 1
 * es 100% y va decimoprimero).
 */

export interface AttendanceRank {
  /** Puesto, empezando en 1. Los empatados comparten puesto. */
  rank: number
  /** Sobre cuántos miembros activos se calculó. */
  total: number
  /** La asistencia ajustada, en porcentaje. */
  pct: number
}

export function attendanceRanking(
  memberIds: string[],
  scores: Record<string, number>,
): Record<string, AttendanceRank> {
  const total = memberIds.length
  if (total === 0) return {}

  // Sin historial se arranca en el valor neutro, igual que la convocatoria.
  const rows = memberIds
    .map(id => ({ id, score: scores[id] ?? NEUTRAL_ATTENDANCE }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))

  // Puesto compartido entre empatados: los miembros sin historial están todos
  // en el mismo valor neutro, y repartirlos en puestos distintos sería inventar
  // un orden que el sistema no usa. El grupo por clave entera evita que el
  // ruido de coma flotante rompa un empate real.
  const out: Record<string, AttendanceRank> = {}
  let rank = 0
  let prevKey: number | null = null
  rows.forEach((row, i) => {
    const key = Math.round(row.score * 10000)
    if (key !== prevKey) {
      rank = i + 1
      prevKey = key
    }
    out[row.id] = { rank, total, pct: Math.round(row.score * 100) }
  })
  return out
}
