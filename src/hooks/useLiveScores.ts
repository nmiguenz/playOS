import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

export type LiveScores = Record<string, { a: number; b: number }>

/**
 * El marcador de los partidos que se están jugando, contando los goles.
 *
 * Hace falta porque `matches.final_score` recién se escribe al cerrar el
 * partido: en una lista, uno en juego se veía con un guion donde tendría que
 * ir cómo va.
 *
 * Devuelve solo los que tienen al menos un gol; el resto no está en el mapa y
 * quien lo use decide qué mostrar (0-0 es un marcador válido, así que un
 * partido en juego sin goles igual entra con ceros).
 *
 * Con la lista vacía no consulta nada ni abre canales.
 */
export function useLiveScores(matchIds: string[]): LiveScores {
  const [scores, setScores] = useState<LiveScores>({})
  // Los ids llegan como array nuevo en cada render; la clave estable es el texto.
  const key = matchIds.join(',')

  const load = useCallback(async () => {
    const ids = key ? key.split(',') : []
    if (ids.length === 0) return
    const { data } = await supabase.from('goals').select('match_id, team').in('match_id', ids)
    const out: LiveScores = {}
    for (const id of ids) out[id] = { a: 0, b: 0 }
    for (const g of (data ?? []) as { match_id: string; team: 'A' | 'B' }[]) {
      const s = out[g.match_id]
      if (!s) continue
      if (g.team === 'A') s.a++; else s.b++
    }
    setScores(out)
  }, [key])

  useEffect(() => {
    const ids = key ? key.split(',') : []
    if (ids.length === 0) return

    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()

    // Un canal por partido: el filtro de realtime es por fila, no acepta listas.
    // En la práctica hay uno solo en juego a la vez.
    const channels = ids.map(id =>
      supabase
        .channel(`goals:scores:${id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'goals', filter: `match_id=eq.${id}` },
          () => { load() },
        )
        .subscribe(),
    )
    return () => { for (const c of channels) supabase.removeChannel(c) }
  }, [key, load])

  return scores
}
