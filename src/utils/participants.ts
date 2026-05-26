import type { MatchParticipantWithUser } from '@/types/app.types'

// A participant is either a registered user (has `users`) or a guest (has `guest_name`).
export function isGuest(p: MatchParticipantWithUser): boolean {
  return !p.users
}

export function participantFullName(p: MatchParticipantWithUser): string {
  if (p.users) return `${p.users.first_name} ${p.users.last_name}`.trim()
  return p.guest_name ?? 'Invitado'
}

export function participantShortName(p: MatchParticipantWithUser): string {
  if (p.users) return p.users.display_name || p.users.last_name
  return p.guest_name ?? 'Invitado'
}

export function participantInitials(p: MatchParticipantWithUser): string {
  if (p.users) return `${p.users.first_name[0] ?? ''}${p.users.last_name[0] ?? ''}`.toUpperCase()
  const parts = (p.guest_name ?? 'Invitado').trim().split(/\s+/)
  return ((parts[0]?.[0] ?? 'I') + (parts[1]?.[0] ?? '')).toUpperCase()
}

export function participantPhoto(p: MatchParticipantWithUser): string | null {
  return p.users?.profile_photo_url ?? null
}
