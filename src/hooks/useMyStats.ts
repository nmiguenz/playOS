import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { adjustedAttendance } from '@/utils/attendance'

export interface MyStats {
  played: number
  goals: number
  avgRating: number | null
  /** Asistencia ajustada (mismo criterio que la prioridad de convocatoria). */
  attendance: number
}

/** Los cuatro números de la franja "Tus números" en la Home. */
export function useMyStats() {
  const session = useAuthStore(s => s.session)
  const [stats, setStats] = useState<MyStats | null>(null)

  useEffect(() => {
    const uid = session?.user.id
    if (!uid) return
    let cancelled = false

    ;(async () => {
      const [{ data: parts }, { data: goals }, { data: ratings }] = await Promise.all([
        supabase
          .from('match_participants')
          .select('attendance_status, matches!inner(status)')
          .eq('user_id', uid)
          .eq('data_removed', false)
          .in('attendance_status', ['confirmed', 'absent'])
          .eq('matches.status', 'finished'),
        supabase.from('goals').select('id').eq('scorer_id', uid),
        supabase.from('player_ratings').select('rating').eq('rated_user_id', uid),
      ])

      if (cancelled) return

      const rows = (parts ?? []) as unknown as { attendance_status: string }[]
      const played = rows.filter(r => r.attendance_status === 'confirmed').length
      const committed = rows.length
      const rt = (ratings ?? []).map(r => r.rating)

      setStats({
        played,
        goals: (goals ?? []).length,
        avgRating: rt.length > 0 ? rt.reduce((s, v) => s + v, 0) / rt.length : null,
        attendance: committed > 0 ? adjustedAttendance(played, committed) : 0,
      })
    })()

    return () => { cancelled = true }
  }, [session?.user.id])

  return stats
}
