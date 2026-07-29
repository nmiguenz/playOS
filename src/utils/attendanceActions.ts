import { supabase } from '@/lib/supabase'
import { findConfirmedOverlap, overlapMessage, type MatchTimeWindow } from '@/utils/overlap'

/**
 * Confirmar asistencia ("Voy"), en un solo lugar.
 *
 * Vive acá y no en cada pantalla porque son tres escrituras con reglas finas
 * (cupo lleno → lista de espera, solapamiento bloqueante, alta en el evento sin
 * pisarle el rol a un admin). Tenerlo duplicado ya provocó bugs.
 */

export interface ConfirmTarget extends MatchTimeWindow {
  total_slots: number
  event_id: string | null
}

export type ConfirmResult =
  | { ok: true; status: 'confirmed' | 'waitlist' }
  | { ok: false; error: string }

export async function confirmAttendance(args: {
  participantId: string
  userId: string | null
  match: ConfirmTarget
  /** Confirmados que ya tiene el partido, para saber si queda lugar. */
  confirmedCount: number
}): Promise<ConfirmResult> {
  const { participantId, userId, match, confirmedCount } = args
  const status = confirmedCount < match.total_slots ? 'confirmed' : 'waitlist'

  // No se puede jugar dos partidos que se superponen.
  if (status === 'confirmed' && userId) {
    const conflict = await findConfirmedOverlap(userId, match)
    if (conflict) return { ok: false, error: overlapMessage(conflict) }
  }

  const { error } = await supabase
    .from('match_participants')
    .update({ attendance_status: status })
    .eq('id', participantId)
  if (error) return { ok: false, error: 'No se pudo guardar tu respuesta.' }

  // Al confirmar en un partido de evento, el jugador queda como miembro activo.
  // Ojo: nada de upsert acá — pisaría el `role` de un admin y lo degradaría.
  if (status === 'confirmed' && match.event_id && userId) {
    const { data: existing } = await supabase
      .from('event_members')
      .select('id, status')
      .eq('event_id', match.event_id)
      .eq('user_id', userId)
      .maybeSingle()
    if (!existing) {
      await supabase.from('event_members')
        .insert({ event_id: match.event_id, user_id: userId, role: 'member', status: 'active' })
    } else if (existing.status !== 'active') {
      await supabase.from('event_members').update({ status: 'active' }).eq('id', existing.id)
    }
  }

  // El split invitado/espera se recalcula server-side (toca filas de otros).
  if (match.event_id) {
    await supabase.rpc('recompute_invitations', { p_match_id: match.id })
  }

  return { ok: true, status }
}
