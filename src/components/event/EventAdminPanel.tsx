import { useState } from 'react'
import { MapPin, Pencil } from 'lucide-react'
import type { Database } from '@/types/database.types'
import type { EventMember } from '@/types/app.types'
import { PlayerAvatar } from './PlayerAvatar'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { SectionLabel } from '@/components/ui/Card'
import { initialLastName } from '@/utils/participants'
import { inputClass } from '@/components/ui/form'

type Event = Database['public']['Tables']['events']['Row']

const rowClass = 'flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2'

interface Props {
  open: boolean
  event: Event
  members: EventMember[]
  isAdmin: boolean
  isOriginalOrganizer: boolean
  sessionUserId: string | undefined
  // búsqueda / invitación
  searchQuery: string
  searchResults: EventMember['users'][]
  searching: boolean
  inviting: string | null
  removingMember: string | null
  leaving: boolean
  onSearchChange: (v: string) => void
  onInvite: (userId: string) => void
  onIncludeMember: (memberId: string) => void
  onPromote: (memberId: string) => void
  onDemote: (memberId: string) => void
  onRemoveMember: (m: EventMember) => void
  onLeave: () => void
  onEdit: () => void
  onClose: () => void
}

export function EventAdminPanel(props: Props) {
  const {
    open, event, members, isAdmin, isOriginalOrganizer, sessionUserId,
    searchQuery, searchResults, searching, inviting, removingMember, leaving,
    onSearchChange, onInvite, onIncludeMember, onPromote, onDemote, onRemoveMember,
    onLeave, onEdit, onClose,
  } = props
  const [confirmLeave, setConfirmLeave] = useState(false)

  const isFinished = !event.is_active
  const activeMembers = members.filter(m => m.status === 'active')
  const invitedMembers = members.filter(m => m.status === 'invited')
  const canLeave = !isOriginalOrganizer && activeMembers.some(m => m.user_id === sessionUserId)

  return (
    <Sheet open={open} onClose={onClose} title="Opciones del evento">
      {event.location_name && (
        <p className="flex items-center gap-2 text-sm text-fg">
          <MapPin size={15} className="text-fg-muted shrink-0" />
          {event.location_name}
        </p>
      )}

      {isFinished && (
        <div className="rounded-card border border-border bg-surface-2 px-3 py-2.5">
          <p className="text-sm font-medium text-fg">Evento finalizado</p>
          <p className="text-xs text-fg-muted mt-0.5">
            Queda como historial: no se configura ni se suman jugadores.
          </p>
        </div>
      )}

      {isAdmin && (
        <Button variant="secondary" full size="sm" onClick={onEdit}>
          <Pencil size={14} /> {isFinished ? 'Ver la configuración' : 'Editar o finalizar evento'}
        </Button>
      )}

      {/* A un evento archivado no se suma gente nueva */}
      {isAdmin && !isFinished && (
        <div className="space-y-2">
          <SectionLabel>Invitar jugadores</SectionLabel>
          <input
            value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
            placeholder="Buscar por nombre o usuario"
            className={inputClass}
          />
          {searching && <p className="text-xs text-fg-muted">Buscando…</p>}
          {searchResults.length > 0 && (
            <div className="space-y-1.5">
              {searchResults.map(u => (
                <div key={u.id} className={rowClass}>
                  <PlayerAvatar user={u} size={28} />
                  <span className="text-sm text-fg truncate flex-1 min-w-0">
                    {u.first_name} {u.last_name}
                    <span className="text-fg-muted"> @{u.username}</span>
                  </span>
                  <Button size="sm" disabled={inviting === u.id} onClick={() => onInvite(u.id)}>
                    {inviting === u.id ? '…' : 'Invitar'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <SectionLabel>Miembros · {activeMembers.length}</SectionLabel>
        <div className="space-y-1.5">
          {activeMembers.map(m => {
            const isMe = m.user_id === sessionUserId
            // Al organizador original no se lo puede degradar ni quitar.
            const locked = m.user_id === event.main_organizer_id
            return (
              <div key={m.id} className={rowClass}>
                <PlayerAvatar user={m.users} size={28} />
                <span className="text-sm text-fg truncate flex-1 min-w-0">
                  {initialLastName(m.users)}
                  {m.role === 'admin' && <span className="text-2xs text-accent"> · admin</span>}
                </span>
                {isAdmin && !isMe && !locked && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => m.role === 'member' ? onPromote(m.id) : onDemote(m.id)}>
                      {m.role === 'member' ? 'Hacer admin' : 'Quitar admin'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-live hover:text-live"
                      disabled={removingMember === m.id}
                      onClick={() => onRemoveMember(m)}
                    >
                      Quitar
                    </Button>
                  </>
                )}
              </div>
            )
          })}
        </div>

        {invitedMembers.length > 0 && (
          <>
            <SectionLabel className="pt-2">Invitaciones pendientes</SectionLabel>
            <div className="space-y-1.5">
              {invitedMembers.map(m => (
                <div key={m.id} className={rowClass}>
                  <PlayerAvatar user={m.users} size={28} />
                  <span className="text-sm text-fg truncate flex-1 min-w-0">{initialLastName(m.users)}</span>
                  {isAdmin ? (
                    <Button size="sm" variant="ghost" onClick={() => onIncludeMember(m.id)}>Incluir</Button>
                  ) : (
                    <span className="text-2xs text-attention">Pendiente</span>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {canLeave && (
        <div className="pt-3 border-t border-border">
          {!confirmLeave ? (
            <Button variant="danger" full size="sm" onClick={() => setConfirmLeave(true)}>
              Salir del evento
            </Button>
          ) : (
            <div className="rounded-card border border-live/30 bg-live/10 p-3 space-y-2">
              <p className="text-sm font-medium text-live">¿Salir de este evento?</p>
              <p className="text-xs text-fg-muted">
                Te damos de baja del evento y de los partidos activos que tenías confirmados.
              </p>
              <div className="flex gap-2">
                <Button variant="dangerSolid" size="sm" className="flex-1" disabled={leaving} onClick={onLeave}>
                  {leaving ? 'Saliendo…' : 'Sí, salir'}
                </Button>
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => setConfirmLeave(false)}>
                  Volver
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}
