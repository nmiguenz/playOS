import { ChevronDown, ChevronUp, Check, X, Star } from 'lucide-react'
import { AttendanceInfoButton } from '@/components/match/AttendanceInfoModal'
import { teamName } from '@/utils/formations'
import { participantFullName, participantInitials, participantPhoto } from '@/utils/participants'
import { formatPosition } from '@/utils/formatters'
import type { AttendanceRank } from '@/utils/attendanceRank'
import type { MatchParticipantWithUser, MatchWithDetails } from '@/types/app.types'

// El estado usa la misma palabra que el botón: se dice "Voy", así que el estado
// es "Va". "Rechazó" sonaba a trámite y confundía.
const LABEL: Record<string, string> = {
  invited: 'Falta responder',
  confirmed: 'Va',
  declined: 'No va',
  absent: 'Faltó',
  waitlist: 'En espera',
}

const COLOR: Record<string, string> = {
  invited: 'text-attention',
  confirmed: 'text-accent',
  declined: 'text-live',
  absent: 'text-live',
  waitlist: 'text-attention',
}

interface Props {
  match: MatchWithDetails
  participants: MatchParticipantWithUser[]
  open: boolean
  onToggle: () => void
  /** Un admin ve estados y puede confirmar o bajar jugadores. */
  isAdmin: boolean
  isOpenMatch: boolean
  isFull: boolean
  responding: boolean
  cutoffHours: number
  /**
   * Puesto en el ranking de asistencia del evento, que es lo que define la
   * convocatoria. Solo relevante en partidos de evento abiertos; `null` cuando
   * el jugador no está en el ranking (invitado sin cuenta, partido suelto).
   */
  rankOf: (uid: string | null | undefined) => AttendanceRank | null
  /** Valoración global del jugador (la que ven los no-admins). */
  globalRating: Record<string, number>
  /** Valoración de este partido, si ya se reveló. */
  matchRating: Record<string, number>
  ratingsRevealed: boolean
  onAct: (participant: MatchParticipantWithUser, action: 'confirm' | 'cancel') => void
}

export function MatchRoster({
  match, participants, open, onToggle, isAdmin, isOpenMatch, isFull,
  responding, cutoffHours, rankOf, globalRating, matchRating, ratingsRevealed, onAct,
}: Props) {
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-semibold text-fg">
            Jugadores <span className="tabular text-fg-muted">{participants.length}</span>
          </h2>
          {isOpenMatch && match.event_id && <AttendanceInfoButton cutoffHours={cutoffHours} />}
        </div>
        <button onClick={onToggle} className="text-fg-muted hover:text-fg transition-colors" aria-expanded={open}>
          {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>
      </div>

      {open && (participants.length === 0 ? (
        <p className="text-sm text-fg-muted">Todavía no hay jugadores invitados.</p>
      ) : (
        <div className="rounded-card border border-border bg-surface overflow-hidden">
          {participants.map(p => {
            const photo = participantPhoto(p)
            const rank = isOpenMatch && match.event_id && !p.data_removed ? rankOf(p.user_id) : null
            return (
              <div key={p.id} className="flex items-center gap-3 px-3 py-2.5 border-b border-border last:border-0">
                <span className="h-9 w-9 rounded-full overflow-hidden bg-surface-2 border border-border grid place-items-center shrink-0">
                  {photo
                    ? <img src={photo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    : <span className="text-2xs font-bold text-fg-muted">{participantInitials(p)}</span>}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-fg truncate">{participantFullName(p)}</p>
                  <p className="text-2xs text-fg-muted truncate">
                    {!p.users ? 'Invitado sin cuenta'
                      : p.data_removed ? <span className="italic">Datos eliminados por el jugador</span>
                      : (
                        <>
                          {formatPosition(p.users.general_position)}
                          {rank && (
                            <span className="tabular"> · puesto {rank.rank} de {rank.total}</span>
                          )}
                        </>
                      )}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  {isAdmin ? (
                    <>
                      <span className={`text-2xs font-semibold ${COLOR[p.attendance_status] ?? 'text-fg-muted'}`}>
                        {LABEL[p.attendance_status] ?? p.attendance_status}
                      </span>
                      {p.team && (
                        <p className="text-2xs text-fg-muted">
                          {teamName(p.team, match)}
                        </p>
                      )}
                      {ratingsRevealed && matchRating[p.user_id ?? ''] != null && (
                        <p className="tabular text-2xs text-fg-muted">
                          {matchRating[p.user_id ?? ''].toFixed(1)}
                        </p>
                      )}
                    </>
                  ) : (
                    <span className="tabular inline-flex items-center gap-0.5 text-xs text-fg-muted">
                      {globalRating[p.user_id ?? ''] != null ? (
                        <>
                          <Star size={11} className="fill-current" />
                          {globalRating[p.user_id ?? ''].toFixed(1)}
                        </>
                      ) : '—'}
                    </span>
                  )}
                </div>

                {isAdmin && isOpenMatch && (
                  p.attendance_status === 'confirmed' ? (
                    <button
                      onClick={() => onAct(p, 'cancel')}
                      disabled={responding}
                      aria-label={`Bajar a ${participantFullName(p)}`}
                      className="h-8 w-8 shrink-0 grid place-items-center rounded-full bg-live/12 text-live hover:bg-live/20 disabled:opacity-40 transition-colors"
                    >
                      <X size={15} />
                    </button>
                  ) : !isFull ? (
                    <button
                      onClick={() => onAct(p, 'confirm')}
                      disabled={responding}
                      aria-label={`Confirmar a ${participantFullName(p)}`}
                      className="h-8 w-8 shrink-0 grid place-items-center rounded-full bg-accent/12 text-accent hover:bg-accent/20 disabled:opacity-40 transition-colors"
                    >
                      <Check size={15} />
                    </button>
                  ) : null
                )}
              </div>
            )
          })}
        </div>
      ))}
    </section>
  )
}
