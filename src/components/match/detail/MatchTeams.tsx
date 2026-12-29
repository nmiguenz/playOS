import { ChevronDown, ChevronUp } from 'lucide-react'
import { FormationBoard, type Assign } from '@/components/match/FormationBoard'
import type { BibPair } from '@/utils/bibs'
import type { MatchParticipantWithUser } from '@/types/app.types'
import type { ReactNode } from 'react'

export interface BoardProps {
  matchId: string
  confirmed: MatchParticipantWithUser[]
  initialFormationA: string | null
  initialFormationB: string | null
  initialTeamAName: string | null
  initialTeamBName: string | null
  bibs: BibPair
  locked: boolean
  preview: Assign | null
  /** Goles + puntuación por participante: desempata quién va más adelante. */
  attack: Record<string, number>
  renderBalance: (assign: Assign) => ReactNode
  goalsByParticipant: Record<string, number>
}

interface Props {
  board: BoardProps
  /** Un admin puede armarlos; el resto solo mira. */
  canEdit: boolean
  /** Colapsable para los admins; para los jugadores va siempre abierto. */
  collapsible: boolean
  open: boolean
  onToggle: () => void
  onSaved: () => void | Promise<void>
  /** Cantidad de confirmados: al cambiar se remonta el tablero. */
  confirmedCount: number
}

export function MatchTeams({ board, canEdit, collapsible, open, onToggle, onSaved, confirmedCount }: Props) {
  // Mientras no estén confirmados por un admin, lo que se ve es una previa.
  const title = canEdit ? 'Formar equipos' : board.locked ? 'Equipos' : 'Equipos (previa)'

  const boardEl = (
    <FormationBoard
      key={`fb-${canEdit ? 'edit' : 'view'}-${confirmedCount}`}
      {...board}
      canEdit={canEdit}
      onSaved={onSaved}
    />
  )

  if (!collapsible) {
    return (
      <section>
        <h2 className="text-sm font-semibold text-fg mb-2">{title}</h2>
        {boardEl}
      </section>
    )
  }

  return (
    <section className="rounded-card border border-border bg-surface p-4 space-y-3">
      <button onClick={onToggle} className="w-full flex items-center justify-between" aria-expanded={open}>
        <h3 className="text-sm font-semibold text-fg">{title}</h3>
        {open ? <ChevronUp size={17} className="text-fg-muted" /> : <ChevronDown size={17} className="text-fg-muted" />}
      </button>
      {open && boardEl}
    </section>
  )
}
