export type MatchStatus = 'created' | 'full' | 'in_progress' | 'finished' | 'cancelled'
export type AttendanceStatus = 'invited' | 'confirmed' | 'declined' | 'absent' | 'waitlist'
export type Team = 'A' | 'B'
export type WinningTeam = 'A' | 'B' | 'draw'
export type GeneralPosition = 'goalkeeper' | 'defender' | 'midfielder' | 'forward'
export type BadgeType = 'regular_player' | 'always_present' | 'recurring_organizer'
export type RoleInMatch = 'player' | 'organizer' | 'both'
export type EventType = 'single' | 'recurring'
export type Frequency = 'weekly' | 'biweekly'

/** Lo público de un usuario. Ver `lib/userColumns.ts`. */
export interface UserProfile {
  id: string
  username: string
  first_name: string
  last_name: string
  profile_photo_url: string | null
  city: string
  country: string
  general_position: GeneralPosition
  specific_position: string | null
  favorite_event_id: string | null
  global_points: number
  display_name: string | null
  created_at: string
}

export interface UserStats {
  user_id: string
  matches_invited: number
  matches_confirmed: number
  matches_played: number
  matches_cancelled: number
  commitment_ratio: number
  average_rating: number | null
  last_updated_at: string
}

export interface MatchWithDetails {
  id: string
  event_id: string | null
  sport: string
  match_date: string
  start_time: string
  estimated_duration_minutes: number
  location_name: string | null
  location_address: string | null
  location_lat: number | null
  location_lng: number | null
  place_id: string | null
  total_slots: number
  status: MatchStatus
  created_by: string
  created_at: string
  started_at: string | null
  invite_token: string | null
  winning_team: WinningTeam | null
  final_score: string | null
  formation_a: string | null
  formation_b: string | null
  team_a_name: string | null
  team_b_name: string | null
  viewer_token: string | null
  winner_photo_url: string | null
  winner_photo_pos: number | null
  duration_played_seconds: number | null
  finished_at: string | null
  confirm_cutoff_hours: number
  teams_confirmed_at: string | null
  teams_confirmed_by: string | null
  min_players: number | null
  late_cancel_hours: number
  voting_window_hours: number
  mvp_quorum_pct: number
  /** Las pecheras, heredadas del evento. Ver `utils/bibs.ts`. */
  bib_a: string | null
  bib_b: string | null
}

export interface EventMember {
  id: string
  event_id: string
  user_id: string
  role: 'member' | 'admin'
  points: number
  status: 'active' | 'invited' | 'left'
  joined_at: string
  users: UserProfile
}

export interface EventWithDetails {
  id: string
  event_name: string
  event_type: EventType
  frequency: Frequency | null
  day_of_week: number | null
  start_time: string | null
  main_organizer_id: string
  is_active: boolean
  created_at: string
  location_name: string | null
  location_address: string | null
  location_lat: number | null
  location_lng: number | null
  place_id: string | null
  confirm_cutoff_hours: number
  // Valores que hereda cada partido del evento
  default_duration_minutes: number | null
  default_total_slots: number | null
  min_players: number | null
  late_cancel_hours: number
  voting_window_hours: number
  mvp_quorum_pct: number
  /** Las pecheras del evento; el partido las hereda. Ver `utils/bibs.ts`. */
  bib_a: string | null
  bib_b: string | null
}

export interface MatchParticipantWithUser {
  id: string
  match_id: string
  user_id: string | null
  role_in_match: RoleInMatch
  attendance_status: AttendanceStatus
  team: Team | null
  slot_index: number | null
  guest_name: string | null
  late_cancel: boolean
  data_removed: boolean
  created_at: string
  users: UserProfile | null
}
