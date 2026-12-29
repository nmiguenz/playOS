import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { WITH_USER } from '@/lib/userColumns'
import type { MatchParticipantWithUser } from '@/types/app.types'
import type { Database } from '@/types/database.types'

type Goal = Database['public']['Tables']['goals']['Row']

/**
 * Los goles de un partido en juego, en vivo.
 *
 * Es la única suscripción de realtime que la decisión D-018 da por buena, y
 * hasta ahora solo la usaba la pantalla del partido. `matchId` en null no abre
 * ningún canal ni hace ninguna consulta: sin partido jugándose, la Home queda
 * exactamente como estaba.
 *
 * Además de los goles devuelve `flash`: cuál fue el gol que entró MIENTRAS
 * mirabas, y a qué hora local llegó. Se marca acá, en el callback del canal,
 * porque es el único lugar que sabe la diferencia entre "esto acaba de pasar" y
 * "esto ya estaba cuando abriste".
 */
export function useLiveGoals(matchId: string | null) {
  const [goals, setGoals] = useState<Goal[]>([])
  const [participants, setParticipants] = useState<MatchParticipantWithUser[]>([])
  const [flash, setFlash] = useState<{ goalId: string; at: number } | null>(null)

  // Los goles ya vistos. Se guardan TODOS y no solo el último porque el
  // organizador puede deshacer: con "el último" alcanzaba, borrar un gol
  // convertía al anterior en el último otra vez y lo hacía destellar de nuevo,
  // como si acabaran de convertirlo.
  const seenRef = useRef<Set<string> | null>(null)

  const loadGoals = useCallback(async () => {
    if (!matchId) return
    const { data } = await supabase
      .from('goals').select('*').eq('match_id', matchId)
      .order('created_at', { ascending: true })
    const rows = (data ?? []) as Goal[]
    setGoals(rows)

    const newest = rows.length > 0 ? rows[rows.length - 1] : null
    // La primera carga no destella: lo que ya estaba no "acaba de pasar".
    if (seenRef.current && newest && !seenRef.current.has(newest.id)) {
      setFlash({ goalId: newest.id, at: Date.now() })
    }
    seenRef.current = new Set(rows.map(g => g.id))
  }, [matchId])

  const loadParticipants = useCallback(async () => {
    if (!matchId) return
    const { data } = await supabase
      .from('match_participants').select(WITH_USER)
      .eq('match_id', matchId).eq('attendance_status', 'confirmed')
    setParticipants((data as unknown as MatchParticipantWithUser[]) ?? [])
  }, [matchId])

  useEffect(() => {
    // Cambió de partido: lo que se sabía del anterior no aplica.
    seenRef.current = null
    if (!matchId) return

    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadGoals()
    loadParticipants()

    const channel = supabase
      .channel(`goals:home:${matchId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'goals', filter: `match_id=eq.${matchId}` },
        () => { loadGoals() },
      )
      .subscribe()

    // Sin esto queda un canal abierto por cada visita a la Home.
    return () => { supabase.removeChannel(channel) }
  }, [matchId, loadGoals, loadParticipants])

  // Sin partido en vivo no hay nada que mostrar, aunque haya quedado del anterior.
  if (!matchId) return { goals: [], participants: [], flash: null }
  return { goals, participants, flash }
}
