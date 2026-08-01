import { useElapsed } from '@/hooks/useElapsed'
import { teamName } from '@/utils/formations'
import { formatTime } from '@/utils/formatters'
import { participantShortName } from '@/utils/participants'
import type { MatchParticipantWithUser } from '@/types/app.types'
import type { Database } from '@/types/database.types'

type Goal = Database['public']['Tables']['goals']['Row']

/** Cuánto se ve un gol antes de irse solo. */
const FLASH_MS = 60_000

export interface LiveMatchInfo {
  started_at: string | null
  start_time: string
  estimated_duration_minutes: number
  team_a_name: string | null
  team_b_name: string | null
}

interface Props {
  match: LiveMatchInfo
  goals: Goal[]
  participants: MatchParticipantWithUser[]
  /** El gol que entró por realtime mientras mirabas, con la hora local en que llegó. */
  flash: { goalId: string; at: number } | null
}

/**
 * Cómo va el partido que se está jugando: el reloj, el marcador, y el gol
 * recién convertido.
 *
 * La fila es la misma que la lista de partidos del evento (`EventMatchesTab`):
 * rail con el horario a la izquierda separado por un hairline, los equipos
 * apilados en el medio, el marcador a la derecha. Acá el rail muestra el reloj
 * corriendo en lugar de la fecha, y el marcador va en el color de en vivo.
 *
 * Es un componente aparte y no un pedazo de la Home por una razón concreta: el
 * reloj cambia estado una vez por segundo. Metido en la Home, la pantalla
 * entera —la tira de la semana, los pendientes, tus números, el FAQ— se
 * repintaría 60 veces por minuto durante todo el partido.
 *
 * De paso, ese mismo tick es el que hace desaparecer el gol al minuto: no hace
 * falta ningún setTimeout, alcanza con recalcular en cada segundo si todavía
 * está fresco.
 */
export function LiveScore({ match, goals, participants, flash }: Props) {
  const { now, running, minutes, isOvertime } =
    useElapsed(match.started_at, match.estimated_duration_minutes)

  const scoreA = goals.filter(g => g.team === 'A').length
  const scoreB = goals.filter(g => g.team === 'B').length
  const nameA = teamName('A', match.team_a_name, match.team_b_name)
  const nameB = teamName('B', match.team_a_name, match.team_b_name)

  // El último gol cargado. `goals` viene ordenado por created_at ascendente.
  const last = goals.length > 0 ? goals[goals.length - 1] : null

  // Se muestra por dos motivos distintos, y con uno solo no alcanza:
  //   - Llegó mientras mirabas. Es el caso principal y no depende de ningún
  //     reloj, así que anda aunque el teléfono tenga la hora corrida.
  //   - Se convirtió hace menos de un minuto. Cubre al que abre la app justo
  //     después: lo agarra por lo que le queda.
  const arrivedNow = last != null && flash?.goalId === last.id && now - flash.at < FLASH_MS
  const scoredNow = last != null && now - new Date(last.created_at).getTime() < FLASH_MS
  const fresh = last != null && (arrivedNow || scoredNow) ? last : null

  return (
    <div className="mt-4 rounded-card border border-border bg-surface overflow-hidden">
      <div className="flex items-stretch gap-3 px-3 py-3">
        {/* Rail: a qué hora arrancó y cuánto lleva */}
        <div className="flex flex-col items-center justify-center w-14 shrink-0 border-r border-border pr-2 gap-1">
          <span className="tabular text-2xs text-fg-muted">{formatTime(match.start_time)}</span>
          <span className={`tabular text-2xs font-semibold ${isOvertime ? 'text-attention' : 'text-live'}`}>
            {running ? `${minutes}'` : '--'}
          </span>
        </div>

        {/* Los equipos, uno por línea. Va en negrita el que está arriba. */}
        <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
          <TeamLine name={nameA} side="A" leading={scoreA > scoreB} />
          <TeamLine name={nameB} side="B" leading={scoreB > scoreA} />
        </div>

        {/* Marcador, en el color de en vivo */}
        <div className="flex flex-col items-center justify-center w-6 shrink-0 gap-1">
          <span className="tabular text-sm font-bold text-live leading-5">{scoreA}</span>
          <span className="tabular text-sm font-bold text-live leading-5">{scoreB}</span>
        </div>
      </div>

      {fresh && (
        <div className="flex items-center gap-2 px-3 py-2 border-t border-border">
          <span className={`h-2 w-2 rounded-full shrink-0 ${fresh.team === 'A' ? 'bg-team-a' : 'bg-team-b'}`} />
          <span className="text-sm">⚽</span>
          <span className="text-sm font-medium text-fg truncate flex-1">
            {scorerName(fresh, participants, match)}
          </span>
          <span className="tabular text-xs text-fg-muted shrink-0">{fresh.minute ?? 0}&apos;</span>
        </div>
      )}
    </div>
  )
}

/** Una línea de equipo: el punto hace de escudo, que PlayOS no tiene. */
function TeamLine({ name, side, leading }: { name: string; side: 'A' | 'B'; leading: boolean }) {
  return (
    <span className="flex items-center gap-2 min-w-0 h-5">
      <span className={`h-2 w-2 rounded-full shrink-0 ${side === 'A' ? 'bg-team-a' : 'bg-team-b'}`} />
      <span className={`text-sm truncate ${leading ? 'text-fg font-semibold' : 'text-fg-muted'}`}>
        {name}
      </span>
    </span>
  )
}

/** Quién lo hizo. Un gol sin autor es del equipo, no de nadie. */
function scorerName(g: Goal, participants: MatchParticipantWithUser[], match: LiveMatchInfo): string {
  if (g.scorer_id) {
    const p = participants.find(pp => pp.user_id === g.scorer_id)
    if (p) return participantShortName(p)
  }
  if (g.scorer_name) return g.scorer_name
  return teamName(g.team, match.team_a_name, match.team_b_name)
}
