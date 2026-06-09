import { useState } from 'react'
import { X, MapPin, Pencil } from 'lucide-react'
import type { Database } from '@/types/database.types'
import type { EventMember } from '@/types/app.types'
import { PlayerAvatar } from './PlayerAvatar'
import { initialLastName } from '@/utils/participants'

type Event = Database['public']['Tables']['events']['Row']

interface Props {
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
    event, members, isAdmin, isOriginalOrganizer, sessionUserId,
    searchQuery, searchResults, searching, inviting, removingMember, leaving,
    onSearchChange, onInvite, onIncludeMember, onPromote, onDemote, onRemoveMember, onLeave, onEdit, onClose,
  } = props
  const [confirmLeave, setConfirmLeave] = useState(false)

  const activeMembers = members.filter(m => m.status === 'active')
  const invitedMembers = members.filter(m => m.status === 'invited')

  return (
    <div className="fixed inset-0 z-[70] bg-black/75 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="w-full sm:max-w-md bg-gray-900 border-t sm:border border-white/10 rounded-t-2xl sm:rounded-2xl p-5 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-white font-semibold">Opciones del evento</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={18} /></button>
        </div>

        {/* Lugar */}
        {event.location_name && (
          <div className="flex items-center gap-2 text-gray-300 text-sm">
            <MapPin size={15} className="text-gray-500" />
            <span>{event.location_name}</span>
          </div>
        )}

        {/* Admin: editar */}
        {isAdmin && (
          <button
            onClick={onEdit}
            className="w-full flex items-center justify-center gap-2 border border-gray-700 hover:border-emerald-500 hover:text-emerald-400 text-gray-300 text-sm rounded-xl py-2.5 transition-colors"
          >
            <Pencil size={15} /> Editar / finalizar evento
          </button>
        )}

        {/* Admin: invitar */}
        {isAdmin && (
          <div className="space-y-2">
            <p className="text-gray-400 text-xs font-medium">Invitar jugadores</p>
            <input
              value={searchQuery}
              onChange={e => onSearchChange(e.target.value)}
              placeholder="Buscar por nombre o usuario"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 text-sm"
            />
            {searching && <p className="text-gray-500 text-xs">Buscando…</p>}
            {searchResults.length > 0 && (
              <div className="space-y-1.5">
                {searchResults.map(u => (
                  <div key={u.id} className="flex items-center justify-between bg-gray-800/60 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PlayerAvatar user={u} size={28} />
                      <span className="text-white text-sm truncate">{u.first_name} {u.last_name} <span className="text-gray-500">@{u.username}</span></span>
                    </div>
                    <button
                      onClick={() => onInvite(u.id)}
                      disabled={inviting === u.id}
                      className="text-xs font-medium px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 disabled:opacity-40 hover:bg-emerald-500/30 transition-colors"
                    >
                      {inviting === u.id ? '...' : 'Invitar'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Miembros */}
        <div className="space-y-2">
          <p className="text-gray-400 text-xs font-medium">Miembros ({activeMembers.length})</p>
          <div className="space-y-1.5">
            {activeMembers.map(m => {
              const isMe = m.user_id === sessionUserId
              const isTargetOriginalOrganizer = m.user_id === event.main_organizer_id
              return (
                <div key={m.id} className="flex items-center justify-between bg-gray-800/60 rounded-lg px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <PlayerAvatar user={m.users} size={28} />
                    <span className="text-white text-sm truncate">
                      {initialLastName(m.users)}
                      {m.role === 'admin' && <span className="text-emerald-400 text-xs"> · Admin</span>}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    {isAdmin && !isMe && !isTargetOriginalOrganizer && (
                      <>
                        {m.role === 'member' ? (
                          <button onClick={() => onPromote(m.id)} className="text-xs text-gray-400 hover:text-white transition-colors">Admin</button>
                        ) : (
                          <button onClick={() => onDemote(m.id)} className="text-xs text-gray-400 hover:text-white transition-colors whitespace-nowrap">Quitar admin</button>
                        )}
                        <button
                          onClick={() => onRemoveMember(m)}
                          disabled={removingMember === m.id}
                          className="text-xs text-red-500/70 hover:text-red-400 disabled:opacity-50 transition-colors"
                        >
                          Eliminar
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {invitedMembers.length > 0 && (
            <>
              <p className="text-gray-500 text-xs font-medium mt-3">Invitaciones pendientes</p>
              <div className="space-y-1.5">
                {invitedMembers.map(m => (
                  <div key={m.id} className="flex items-center justify-between bg-gray-800/40 rounded-lg px-3 py-2 opacity-80">
                    <div className="flex items-center gap-2 min-w-0">
                      <PlayerAvatar user={m.users} size={28} />
                      <span className="text-white text-sm truncate">{initialLastName(m.users)}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {isAdmin && (
                        <button onClick={() => onIncludeMember(m.id)} className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors">Incluir</button>
                      )}
                      <span className="bg-yellow-500/20 text-yellow-400 text-[10px] font-medium px-2 py-0.5 rounded">Pendiente</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Salir del evento */}
        {!isOriginalOrganizer && activeMembers.some(m => m.user_id === sessionUserId) && (
          <div className="pt-2 border-t border-white/5">
            {!confirmLeave ? (
              <button
                onClick={() => setConfirmLeave(true)}
                className="w-full border border-gray-700 hover:border-red-500 text-gray-500 hover:text-red-400 text-sm rounded-xl py-2.5 transition-colors"
              >
                Salir del evento
              </button>
            ) : (
              <div className="bg-red-950/40 border border-red-500/30 rounded-xl p-3 space-y-2">
                <p className="text-red-300 text-sm font-medium">¿Salir de este evento?</p>
                <p className="text-gray-400 text-xs">Se te dará de baja del evento y de los partidos activos que tenés confirmados.</p>
                <div className="flex gap-2">
                  <button onClick={onLeave} disabled={leaving} className="flex-1 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg py-2 transition-colors">
                    {leaving ? 'Saliendo…' : 'Sí, salir'}
                  </button>
                  <button onClick={() => setConfirmLeave(false)} className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-semibold rounded-lg py-2 transition-colors">Cancelar</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
