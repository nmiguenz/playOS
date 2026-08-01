import type { ReactNode } from 'react'
import { useElapsed } from '@/hooks/useElapsed'
import { Slab, SlabLabel } from '@/components/ui/Slab'
import { Bib } from '@/components/ui/Bib'
import { SlotMeter } from '@/components/ui/SlotMeter'
import { bibPair } from '@/utils/bibs'
import { teamName } from '@/utils/formations'
import { participantShortName } from '@/utils/participants'
import type { MatchParticipantWithUser } from '@/types/app.types'
import type { Database } from '@/types/database.types'

type Goal = Database['public']['Tables']['goals']['Row']

/** Cuánto se ve un gol antes de irse solo. */
const FLASH_MS = 60_000

export interface SlabMatch {
  started_at: string | null
  estimated_duration_minutes: number
  team_a_name: string | null
  team_b_name: string | null
  bib_a: string | null
  bib_b: string | null
}

export interface LiveData {
  goals: Goal[]
  participants: MatchParticipantWithUser[]
  /** El gol que entró por realtime mientras mirabas, con la hora local en que llegó. */
  flash: { goalId: string; at: number } | null
}

interface Props {
  match: SlabMatch
  /** Arriba de todo: "Martes 21:00 · Cancha Norte". */
  eyebrow: string
  /** Si viene, la placa es un marcador en vivo en lugar de una previa. */
  live?: LiveData | null
  /** Los cupos, para la previa. En un partido que ya arrancó no dicen nada. */
  slots?: { confirmed: number; waitlist: number; total: number } | null
  /** Una línea al pie: "Cancha Norte · 60 min". */
  foot?: string
  /** La acción principal, ya estilada para la placa. */
  children?: ReactNode
  /** Toda la placa lleva al partido. La acción de adentro no se dispara con esto. */
  onOpen?: () => void
  className?: string
}

/**
 * La placa de un partido: la superficie profunda donde va lo que importa.
 *
 * Un solo componente con dos caras, porque son el mismo objeto en dos momentos:
 * antes del partido muestra los dos escudos y cuánta gente falta; con el partido
 * en juego, el minuto, el marcador y el gol recién convertido.
 *
 * OJO: acá adentro no sirve `text-fg`, que sigue al tema. Todo va con
 * `text-on-slab`. La placa es fija en claro y en oscuro.
 */
export function MatchSlab({ match, eyebrow, live, slots, foot, children, onOpen, className = '' }: Props) {
  const { running, minutes, isOvertime } =
    useElapsed(match.started_at, match.estimated_duration_minutes)
  const bibs = bibPair(match)
  const nameA = teamName('A', match)
  const nameB = teamName('B', match)

  const inner = (
    <>
      {(live || eyebrow) && (
        <div className="flex items-center gap-2">
          {live ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-live">
                <span className="h-1.5 w-1.5 rounded-full bg-live animate-pulse" />
                En vivo
              </span>
              <span
                className={`tabular ml-auto text-xs font-bold rounded-full px-2 py-0.5 bg-on-slab/12 ${
                  isOvertime ? 'text-attention' : 'text-on-slab'
                }`}
              >
                {running ? `${minutes}'` : '--'}
              </span>
            </>
          ) : (
            <SlabLabel>{eyebrow}</SlabLabel>
          )}
        </div>
      )}

      <div className="flex items-center gap-3">
        <Side name={nameA} bib={bibs.a} />
        {live
          ? <LiveNumbers goals={live.goals} />
          : <span className="text-2xs uppercase tracking-widest font-bold text-on-slab/50 shrink-0">vs</span>}
        <Side name={nameB} bib={bibs.b} />
      </div>

      {live && <GoalFlash live={live} match={match} />}

      {!live && slots && slots.total > 0 && (
        <SlotMeter onSlab confirmed={slots.confirmed} waitlist={slots.waitlist} total={slots.total} />
      )}

      {!live && foot && (
        <p className="text-2xs text-on-slab/60 text-center">{foot}</p>
      )}
    </>
  )

  return (
    <Slab className={`flex flex-col gap-3 ${className}`}>
      {/* Toda la placa lleva al partido; el botón de adentro queda aparte para
          que no se dispare la navegación al tocarlo. */}
      {onOpen ? (
        <button onClick={onOpen} className="flex flex-col gap-3 text-left w-full">
          {inner}
        </button>
      ) : inner}

      {children}
    </Slab>
  )
}

function Side({ name, bib }: { name: string; bib: ReturnType<typeof bibPair>['a'] }) {
  return (
    <div className="flex-1 min-w-0 flex flex-col items-center gap-1.5">
      <Bib bib={bib} size="lg" onSlab />
      <span className="text-xs font-semibold text-on-slab truncate max-w-full">{name}</span>
    </div>
  )
}

function LiveNumbers({ goals }: { goals: Goal[] }) {
  const a = goals.filter(g => g.team === 'A').length
  const b = goals.filter(g => g.team === 'B').length
  return (
    <p className="tabular text-2xl font-bold text-on-slab shrink-0">
      {a}<span className="text-on-slab/40 mx-1.5 font-light">–</span>{b}
    </p>
  )
}

/**
 * El gol recién convertido. Se muestra por dos motivos y con uno solo no alcanza:
 *   - Llegó mientras mirabas. Es el caso principal y no depende de ningún reloj,
 *     así que anda aunque el teléfono tenga la hora corrida.
 *   - Se convirtió hace menos de un minuto. Cubre al que abre la app justo
 *     después: lo agarra por lo que le queda.
 *
 * Se oculta solo porque el reloj re-renderiza cada segundo: sin ningún setTimeout.
 */
function GoalFlash({ live, match }: { live: LiveData; match: SlabMatch }) {
  const { now } = useElapsed(match.started_at, match.estimated_duration_minutes)
  const last = live.goals.length > 0 ? live.goals[live.goals.length - 1] : null
  if (!last) return null

  const arrivedNow = live.flash?.goalId === last.id && now - live.flash.at < FLASH_MS
  const scoredNow = now - new Date(last.created_at).getTime() < FLASH_MS
  if (!arrivedNow && !scoredNow) return null

  const bibs = bibPair(match)
  return (
    <div className="self-center flex items-center gap-2 rounded-full bg-on-slab/10 pl-2 pr-3 py-1">
      <Bib bib={last.team === 'A' ? bibs.a : bibs.b} size="xs" />
      <span className="text-xs font-medium text-on-slab truncate max-w-[10rem]">
        {scorerName(last, live.participants, match)}
      </span>
      <span className="tabular text-2xs text-on-slab/60">{last.minute ?? 0}&apos;</span>
    </div>
  )
}

/** Quién lo hizo. Un gol sin autor es del equipo, no de nadie. */
function scorerName(g: Goal, participants: MatchParticipantWithUser[], match: SlabMatch): string {
  if (g.scorer_id) {
    const p = participants.find(pp => pp.user_id === g.scorer_id)
    if (p) return participantShortName(p)
  }
  if (g.scorer_name) return g.scorer_name
  return teamName(g.team, match)
}
