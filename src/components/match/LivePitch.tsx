import type { MatchParticipantWithUser } from '@/types/app.types'
import { rowsForTeam, slotPositions, autoRows, fitFormation } from '@/utils/formations'
import type { BibPair } from '@/utils/bibs'
import { Bib } from '@/components/ui/Bib'
import { participantInitials, participantShortName, participantPhoto } from '@/utils/participants'

const POS_BORDER: Record<string, string> = {
  goalkeeper: 'border-attention',
  defender: 'border-blue-400',
  midfielder: 'border-accent',
  forward: 'border-live',
}

interface Props {
  participants: MatchParticipantWithUser[]
  formationA: string | null
  formationB: string | null
  teamAName: string
  teamBName: string
  bibs: BibPair
  goalsByParticipant: Record<string, number>
  canScore: boolean
  onScore: (player: MatchParticipantWithUser) => void
}

export function LivePitch({ participants, formationA, formationB, teamAName, teamBName, bibs, goalsByParticipant, canScore, onScore }: Props) {
  // Zip each team's players (in saved slot order) onto the formation slots so that
  // everyone shows up — including a late-added guest who has no slot_index yet.
  function placements(team: 'A' | 'B', formation: string | null) {
    const players = participants
      .filter(p => p.team === team)
      .sort((a, b) => (a.slot_index ?? 999) - (b.slot_index ?? 999))
    // fitFormation descarta la guardada cuando ya no corresponde al tamaño ni a
    // las líneas que admite: un fútbol 5 armado antes como "1-1-2" se dibuja en
    // dos líneas sin tocar lo que está en la base.
    const fitted = fitFormation(formation, players.length, players.map(p => p.users?.general_position ?? 'midfielder'))
    let slots = slotPositions(rowsForTeam(fitted, players.length), team)
    if (slots.length < players.length) {
      slots = slotPositions(autoRows(Math.max(0, players.length - 1)), team)
    }
    return players.map((p, i) => ({ p, slot: slots[i] })).filter(x => !!x.slot)
  }

  const placedA = placements('A', formationA)
  const placedB = placements('B', formationB)

  // Vertical slot (x = spread, y = depth, A on top) → horizontal pitch (A on left)
  const place = (s: { x: number; y: number }) => ({ hx: s.y, hy: s.x })

  function renderChip(p: MatchParticipantWithUser, hx: number, hy: number) {
    const depthScale = 0.82 + 0.18 * (hy / 100) // players "further back" (top) render a touch smaller
    const goals = goalsByParticipant[p.id] ?? 0
    const photo = participantPhoto(p)
    const border = p.users ? (POS_BORDER[p.users.general_position] ?? 'border-border') : 'border-border'
    return (
      <button
        key={p.id}
        onClick={() => canScore && onScore(p)}
        disabled={!canScore}
        style={{
          left: `${hx}%`,
          top: `${hy}%`,
          transform: `translate(-50%, -50%) rotateX(-16deg) scale(${depthScale})`,
        }}
        className={`absolute flex flex-col items-center gap-0.5 ${canScore ? 'cursor-pointer active:scale-90' : ''} transition-transform`}
      >
        <div className="relative">
          <div className={`w-10 h-10 rounded-full overflow-hidden border-2 ${border} bg-surface-2 flex items-center justify-center shadow-lg`}>
            {photo ? (
              <img src={photo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <span className="text-fg text-xs font-bold">{participantInitials(p)}</span>
            )}
          </div>
          {goals > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-white rounded-full text-[10px] font-bold text-gray-900 flex items-center justify-center">
              {goals === 1 ? '⚽' : goals}
            </span>
          )}
        </div>
        {/* La cancha es verde oscura en los dos temas: el texto va siempre claro. */}
        <span className="text-white text-[9px] font-semibold leading-none whitespace-nowrap drop-shadow">
          {participantShortName(p)}
        </span>
      </button>
    )
  }

  return (
    <div style={{ perspective: '1000px' }} className="w-full">
      <div
        style={{ transform: 'rotateX(16deg)', transformOrigin: 'center top' }}
        className="relative w-full aspect-[16/10] rounded-xl overflow-hidden bg-gradient-to-b from-emerald-700 to-emerald-900 border border-emerald-600/50 shadow-2xl"
      >
        {/* Field markings (horizontal pitch) */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 bottom-0 left-1/2 w-px bg-surface-2" />
          <div className="absolute left-1/2 top-1/2 w-16 h-16 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border" />
          <div className="absolute top-1/2 left-0 h-24 w-10 -translate-y-1/2 border-y border-r border-border" />
          <div className="absolute top-1/2 right-0 h-24 w-10 -translate-y-1/2 border-y border-l border-border" />
        </div>

        {placedA.length > 0 && (
          <span className="absolute top-1.5 left-2 flex items-center gap-1 text-white text-[10px] font-semibold z-10"><Bib bib={bibs.a} size="xs" />{teamAName}</span>
        )}
        {placedB.length > 0 && (
          <span className="absolute top-1.5 right-2 flex items-center gap-1 text-white text-[10px] font-semibold z-10">{teamBName}<Bib bib={bibs.b} size="xs" /></span>
        )}

        {placedA.map(({ p, slot }) => {
          const { hx, hy } = place(slot)
          return renderChip(p, hx, hy)
        })}
        {placedB.map(({ p, slot }) => {
          const { hx, hy } = place(slot)
          return renderChip(p, hx, hy)
        })}
      </div>
      {canScore && (
        <p className="text-center text-fg-muted text-xs mt-2">Tocá el jugador que convirtió para sumar el gol</p>
      )}
    </div>
  )
}
