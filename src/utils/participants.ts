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

// "N. Apellido" — formato usado dentro del evento (inicial del nombre + apellido).
export function initialLastName(u: { first_name: string; last_name: string }): string {
  const i = u.first_name?.[0] ? `${u.first_name[0].toUpperCase()}. ` : ''
  return `${i}${u.last_name ?? ''}`.trim()
}

// Iniciales para el fallback del avatar.
export function userInitials(u: { first_name: string; last_name: string }): string {
  return `${u.first_name?.[0] ?? ''}${u.last_name?.[0] ?? ''}`.toUpperCase()
}

// Edad a partir de date_of_birth (YYYY-MM-DD).
export function ageFromDob(dob: string | null | undefined): number | null {
  if (!dob) return null
  const d = new Date(dob)
  if (isNaN(d.getTime())) return null
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  const m = now.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--
  return age >= 0 && age < 120 ? age : null
}
