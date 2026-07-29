import { ChevronDown, ChevronUp, Check, Link2, Eye, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SectionLabel } from '@/components/ui/Card'
import { formatPosition } from '@/utils/formatters'
import type { Database } from '@/types/database.types'

type UserRow = Database['public']['Tables']['users']['Row']

const inputClass = 'w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus:outline-none focus:border-accent'

interface Props {
  /** Cambiar la cantidad de lugares del partido. */
  canEditSlots: boolean
  totalSlots: number
  confirmedCount: number
  editingSlots: boolean
  newSlots: number | ''
  savingSlots: boolean
  onStartEditSlots: () => void
  onNewSlotsChange: (v: number | '') => void
  onCancelEditSlots: () => void
  onSaveSlots: (n: number) => void

  /** Compartir el link del veedor: solo el organizador, antes de terminar. */
  showVeedor: boolean
  veedorCopied: boolean
  onCopyVeedor: () => void

  /** Invitar jugadores: admins, mientras el partido esté abierto. */
  canInvite: boolean
  inviteOpen: boolean
  onToggleInvite: () => void
  isFull: boolean
  inviteCopied: boolean
  onCopyInvite: () => void
  searchQuery: string
  onSearchChange: (v: string) => void
  searching: boolean
  searchResults: UserRow[]
  searchError: string | null
  inviteSuccess: string | null
  inviting: string | null
  alreadyInvited: (userId: string) => boolean
  onInvite: (user: UserRow) => void
  guestName: string
  onGuestNameChange: (v: string) => void
  addingGuest: boolean
  onAddGuest: () => void

  /** Cancelar el partido: solo el organizador, antes de que arranque. */
  canCancelMatch: boolean
  cancelling: boolean
  onStartCancel: () => void
  onAbortCancel: () => void
  onConfirmCancel: () => void
}

export function MatchAdminTools(p: Props) {
  // Los cupos van de dos en dos (dos equipos) y no pueden bajar de los que ya
  // confirmaron.
  const slotsValid = typeof p.newSlots === 'number'
    && p.newSlots % 2 === 0
    && p.newSlots >= 2
    && p.newSlots >= p.confirmedCount
    && p.newSlots !== p.totalSlots

  return (
    <>
      {p.canEditSlots && (
        <section className="rounded-card border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <SectionLabel>Lugares del partido</SectionLabel>
              <p className="tabular text-sm text-fg mt-0.5">{p.totalSlots}</p>
            </div>
            {p.editingSlots ? (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={p.newSlots}
                  onChange={e => p.onNewSlotsChange(e.target.value === '' ? '' : Number(e.target.value))}
                  min={2} max={50} step={2}
                  className="tabular w-16 bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-sm text-fg text-center focus:outline-none focus:border-accent"
                />
                <Button
                  size="sm"
                  disabled={p.savingSlots || !slotsValid}
                  onClick={() => typeof p.newSlots === 'number' && p.onSaveSlots(p.newSlots)}
                >
                  {p.savingSlots ? '…' : 'Guardar'}
                </Button>
                <Button size="sm" variant="ghost" onClick={p.onCancelEditSlots}>Cancelar</Button>
              </div>
            ) : (
              <Button size="sm" variant="secondary" onClick={p.onStartEditSlots}>Cambiar</Button>
            )}
          </div>
          {p.editingSlots && (
            <p className="text-2xs text-fg-muted mt-2">
              Tienen que ser pares y no menos que los {p.confirmedCount} que ya confirmaron.
            </p>
          )}
        </section>
      )}

      {p.showVeedor && (
        <section className="rounded-card border border-border bg-surface p-4 space-y-2">
          <SectionLabel>Modo veedor</SectionLabel>
          <p className="text-xs text-fg-muted leading-relaxed">
            Compartí este enlace con quien va a cargar los goles en vivo. Puede entrar sin cuenta.
          </p>
          <Button variant="secondary" full size="sm" onClick={p.onCopyVeedor}>
            {p.veedorCopied ? <><Check size={14} /> Link copiado</> : <><Eye size={14} /> Copiar link de veedor</>}
          </Button>
        </section>
      )}

      {p.canInvite && (
        <section className="rounded-card border border-border bg-surface p-4 space-y-3">
          <button onClick={p.onToggleInvite} className="w-full flex items-center justify-between">
            <h3 className="text-sm font-semibold text-fg">Invitar jugadores</h3>
            {p.inviteOpen
              ? <ChevronUp size={17} className="text-fg-muted" />
              : <ChevronDown size={17} className="text-fg-muted" />}
          </button>

          {p.inviteOpen && (p.isFull ? (
            <div className="rounded-lg border border-border bg-surface-2 px-3 py-2.5">
              <p className="text-sm font-medium text-fg">Cupo completo</p>
              <p className="text-xs text-fg-muted mt-0.5">
                No se pueden sumar jugadores hasta que se libere un lugar.
              </p>
            </div>
          ) : (
            <>
              <Button variant="secondary" full size="sm" onClick={p.onCopyInvite}>
                {p.inviteCopied ? <><Check size={14} /> Link copiado</> : <><Link2 size={14} /> Copiar link de invitación</>}
              </Button>

              <div className="relative">
                <input
                  value={p.searchQuery}
                  onChange={e => p.onSearchChange(e.target.value)}
                  placeholder="Buscar por nombre o usuario…"
                  className={inputClass}
                />
                {p.searching && (
                  <span className="absolute right-3 top-2 text-xs text-fg-muted">…</span>
                )}
              </div>

              {p.inviteSuccess && <p className="text-xs text-accent">{p.inviteSuccess}</p>}
              {p.searchError && <p className="text-xs text-live">{p.searchError}</p>}
              {!p.searching && p.searchQuery.trim().length >= 2 && p.searchResults.length === 0 && !p.searchError && (
                <p className="text-sm text-fg-muted">Sin resultados para “{p.searchQuery}”.</p>
              )}

              {p.searchResults.length > 0 && (
                <div className="space-y-1.5">
                  {p.searchResults.map(user => {
                    const added = p.alreadyInvited(user.id)
                    return (
                      <div key={user.id} className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-fg truncate">
                            {user.first_name} {user.last_name}
                          </p>
                          <p className="text-xs text-fg-muted truncate">
                            @{user.username} · {formatPosition(user.general_position)}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant={added ? 'ghost' : 'primary'}
                          disabled={added || p.inviting === user.id}
                          onClick={() => p.onInvite(user)}
                        >
                          {added ? 'Ya está' : p.inviting === user.id ? '…' : 'Invitar'}
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="pt-3 border-t border-border">
                <SectionLabel className="mb-1.5">Alguien sin cuenta</SectionLabel>
                <div className="flex gap-2">
                  <input
                    value={p.guestName}
                    onChange={e => p.onGuestNameChange(e.target.value)}
                    placeholder="Nombre del invitado"
                    className={inputClass}
                  />
                  <Button
                    size="sm"
                    disabled={p.addingGuest || !p.guestName.trim()}
                    onClick={p.onAddGuest}
                    className="shrink-0"
                  >
                    {p.addingGuest ? '…' : <><UserPlus size={14} /> Sumar</>}
                  </Button>
                </div>
              </div>
            </>
          ))}
        </section>
      )}

      {p.canCancelMatch && (
        p.cancelling ? (
          <div className="rounded-card border border-live/30 bg-live/10 p-4 space-y-3">
            <p className="text-sm font-medium text-live">¿Cancelar este partido?</p>
            <p className="text-xs text-fg-muted">
              No se puede deshacer. Todos los participantes lo van a ver como cancelado.
            </p>
            <div className="flex gap-2">
              <Button variant="dangerSolid" size="sm" className="flex-1" onClick={p.onConfirmCancel}>
                Sí, cancelar
              </Button>
              <Button variant="secondary" size="sm" className="flex-1" onClick={p.onAbortCancel}>
                Volver
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" full size="sm" onClick={p.onStartCancel}>
            Cancelar partido
          </Button>
        )
      )}
    </>
  )
}
