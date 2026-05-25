import { supabase } from '@/lib/supabase'
import { formatMatchDate, formatTime } from '@/utils/formatters'

export interface MatchTimeWindow {
  id: string
  match_date: string
  start_time: string
  estimated_duration_minutes: number
}

function windowMs(m: { match_date: string; start_time: string; estimated_duration_minutes: number }) {
  const start = new Date(`${m.match_date}T${m.start_time}`).getTime()
  return { start, end: start + m.estimated_duration_minutes * 60 * 1000 }
}

// Devuelve un partido confirmado del usuario cuyo horario se solapa con `target`,
// o null si no hay conflicto. Solo cuentan partidos confirmados, activos (no
// cancelados ni terminados) y distintos del propio target.
export async function findConfirmedOverlap(
  userId: string,
  target: MatchTimeWindow,
): Promise<MatchTimeWindow | null> {
  const { data } = await supabase
    .from('match_participants')
    .select('matches(id, match_date, start_time, estimated_duration_minutes, status)')
    .eq('user_id', userId)
    .eq('attendance_status', 'confirmed')

  const t = windowMs(target)
  for (const row of (data ?? []) as unknown as { matches: (MatchTimeWindow & { status: string }) | null }[]) {
    const m = row.matches
    if (!m || m.id === target.id) continue
    if (m.status === 'cancelled' || m.status === 'finished') continue
    const w = windowMs(m)
    if (t.start < w.end && w.start < t.end) return m
  }
  return null
}

export function overlapMessage(conflict: MatchTimeWindow): string {
  const start = formatTime(conflict.start_time)
  const endDate = new Date(`${conflict.match_date}T${conflict.start_time}`)
  endDate.setMinutes(endDate.getMinutes() + conflict.estimated_duration_minutes)
  const end = `${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}`
  return `Ya estás confirmado en otro partido el ${formatMatchDate(conflict.match_date)} de ${start} a ${end}. No podés jugar dos partidos que se superponen.`
}
