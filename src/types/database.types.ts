// Manually maintained until replaced by:
// npx supabase gen types typescript --project-id <your-project-id> > src/types/database.types.ts

/**
 * Los avisos que puede generar la base. Cada uno tiene su redacción en
 * `src/utils/notificationCopy.ts`; el texto no viaja en la fila.
 */
export type NotificationKind =
  // Del partido
  | 'match_invited'
  | 'promoted_from_waitlist'
  | 'moved_to_waitlist'
  | 'teams_confirmed'
  | 'match_cancelled'
  | 'match_moved'
  | 'match_finished'
  | 'you_are_mvp'
  | 'match_full'
  | 'match_started'
  // Para los que organizan
  | 'admin_player_dropped'
  | 'admin_low_players'
  | 'admin_unclosed'
  // Recordatorios (los genera el cron)
  | 'reminder_today'
  | 'reminder_cutoff'
  | 'voting_halfway'
  | 'reminder_voting'
  // Del evento
  | 'event_invited'
  | 'made_admin'
  | 'event_finished'
  | 'event_member_joined'

/** Lo que no se puede reconstruir después: el horario viejo, el nombre del que se bajó. */
export interface NotificationData {
  name?: string
  from_date?: string
  from_time?: string
  from_place?: string | null
  missing?: number
  /** Cuándo cierra la votación (instante ISO). */
  closes_at?: string
}

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string
          username: string
          first_name: string
          last_name: string
          email: string
          profile_photo_url: string | null
          date_of_birth: string
          city: string
          country: string
          latitude: number | null
          longitude: number | null
          general_position: 'goalkeeper' | 'defender' | 'midfielder' | 'forward'
          specific_position: string | null
          favorite_event_id: string | null
          global_points: number
          display_name: string | null
          created_at: string
        }
        Insert: {
          id: string
          username: string
          first_name: string
          last_name: string
          email: string
          profile_photo_url?: string | null
          date_of_birth: string
          city: string
          country: string
          latitude?: number | null
          longitude?: number | null
          general_position: 'goalkeeper' | 'defender' | 'midfielder' | 'forward'
          specific_position?: string | null
          favorite_event_id?: string | null
          global_points?: number
          display_name?: string | null
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['users']['Insert']>
        Relationships: []
      }
      user_stats: {
        Row: {
          user_id: string
          matches_invited: number
          matches_confirmed: number
          matches_played: number
          matches_cancelled: number
          commitment_ratio: number
          average_rating: number | null
          last_updated_at: string
        }
        Insert: {
          user_id: string
          matches_invited?: number
          matches_confirmed?: number
          matches_played?: number
          matches_cancelled?: number
          commitment_ratio?: number
          average_rating?: number | null
          last_updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['user_stats']['Insert']>
        Relationships: []
      }
      events: {
        Row: {
          id: string
          event_name: string
          event_type: 'single' | 'recurring'
          frequency: 'weekly' | 'biweekly' | null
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
          // Valores por defecto que hereda cada partido del evento
          default_duration_minutes: number | null
          default_total_slots: number | null
          min_players: number | null
          late_cancel_hours: number
          voting_window_hours: number
          mvp_quorum_pct: number
          // Las pecheras del evento. Se guarda el id ('naranja'), no el color:
          // así corregir un tono es un deploy y no una migración de datos.
          bib_a: string | null
          bib_b: string | null
        }
        Insert: {
          id?: string
          event_name: string
          event_type: 'single' | 'recurring'
          frequency?: 'weekly' | 'biweekly' | null
          day_of_week?: number | null
          start_time?: string | null
          main_organizer_id: string
          is_active?: boolean
          created_at?: string
          location_name?: string | null
          location_address?: string | null
          location_lat?: number | null
          location_lng?: number | null
          place_id?: string | null
          confirm_cutoff_hours?: number
          default_duration_minutes?: number | null
          default_total_slots?: number | null
          min_players?: number | null
          late_cancel_hours?: number
          voting_window_hours?: number
          mvp_quorum_pct?: number
          bib_a?: string | null
          bib_b?: string | null
        }
        Update: Partial<Database['public']['Tables']['events']['Insert']>
        Relationships: []
      }
      matches: {
        Row: {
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
          status: 'created' | 'full' | 'in_progress' | 'finished' | 'cancelled'
          created_by: string
          created_at: string
          started_at: string | null
          invite_token: string | null
          winning_team: 'A' | 'B' | 'draw' | null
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
          // null = el 80% de los cupos, que era la regla fija de antes
          min_players: number | null
          late_cancel_hours: number
          voting_window_hours: number
          mvp_quorum_pct: number
          // Heredadas del evento al crear el partido.
          bib_a: string | null
          bib_b: string | null
        }
        Insert: {
          id?: string
          event_id?: string | null
          sport?: string
          match_date: string
          start_time: string
          estimated_duration_minutes: number
          location_name?: string | null
          location_address?: string | null
          location_lat?: number | null
          location_lng?: number | null
          place_id?: string | null
          total_slots: number
          status?: 'created' | 'full' | 'in_progress' | 'finished' | 'cancelled'
          created_by: string
          created_at?: string
          started_at?: string | null
          invite_token?: string | null
          winning_team?: 'A' | 'B' | 'draw' | null
          final_score?: string | null
          formation_a?: string | null
          formation_b?: string | null
          team_a_name?: string | null
          team_b_name?: string | null
          viewer_token?: string | null
          winner_photo_url?: string | null
          winner_photo_pos?: number | null
          duration_played_seconds?: number | null
          finished_at?: string | null
          confirm_cutoff_hours?: number
          teams_confirmed_at?: string | null
          teams_confirmed_by?: string | null
          min_players?: number | null
          late_cancel_hours?: number
          voting_window_hours?: number
          mvp_quorum_pct?: number
          bib_a?: string | null
          bib_b?: string | null
        }
        Update: Partial<Database['public']['Tables']['matches']['Insert']>
        Relationships: []
      }
      places: {
        Row: {
          id: string
          mapbox_id: string
          name: string | null
          address: string
          lat: number
          lng: number
          created_at: string
        }
        Insert: {
          id?: string
          mapbox_id: string
          name?: string | null
          address: string
          lat: number
          lng: number
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['places']['Insert']>
        Relationships: []
      }
      match_participants: {
        Row: {
          id: string
          match_id: string
          user_id: string | null
          guest_name: string | null
          role_in_match: 'player' | 'organizer' | 'both'
          attendance_status: 'invited' | 'confirmed' | 'declined' | 'absent' | 'waitlist'
          team: 'A' | 'B' | null
          slot_index: number | null
          late_cancel: boolean
          data_removed: boolean
          created_at: string
        }
        Insert: {
          id?: string
          match_id: string
          user_id?: string | null
          guest_name?: string | null
          role_in_match: 'player' | 'organizer' | 'both'
          attendance_status?: 'invited' | 'confirmed' | 'declined' | 'absent' | 'waitlist'
          team?: 'A' | 'B' | null
          slot_index?: number | null
          late_cancel?: boolean
          data_removed?: boolean
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['match_participants']['Insert']>
        Relationships: []
      }
      player_ratings: {
        Row: {
          id: string
          match_id: string
          rater_id: string
          rated_user_id: string
          rating: number
          created_at: string
        }
        Insert: {
          id?: string
          match_id: string
          rater_id: string
          rated_user_id: string
          rating: number
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['player_ratings']['Insert']>
        Relationships: []
      }
      goals: {
        Row: {
          id: string
          match_id: string
          team: 'A' | 'B'
          minute: number | null
          scorer_id: string | null
          scorer_name: string | null
          created_at: string
        }
        Insert: {
          id?: string
          match_id: string
          team: 'A' | 'B'
          minute?: number | null
          scorer_id?: string | null
          scorer_name?: string | null
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['goals']['Insert']>
        Relationships: []
      }
      badges: {
        Row: {
          id: string
          user_id: string
          badge_type: 'regular_player' | 'always_present' | 'recurring_organizer'
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          badge_type: 'regular_player' | 'always_present' | 'recurring_organizer'
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['badges']['Insert']>
        Relationships: []
      }
      event_members: {
        Row: {
          id: string
          event_id: string
          user_id: string
          role: 'member' | 'admin'
          points: number
          status: 'active' | 'invited' | 'left'
          joined_at: string
        }
        Insert: {
          id?: string
          event_id: string
          user_id: string
          role?: 'member' | 'admin'
          points?: number
          status?: 'active' | 'invited' | 'left'
          joined_at?: string
        }
        Update: Partial<Database['public']['Tables']['event_members']['Insert']>
        Relationships: []
      }
      // Solo AVISOS (cosas que pasaron). Las alertas ("te falta responder") no
      // viven acá: se derivan del estado real en usePendingActions.
      // El texto no se guarda: el cliente lo arma desde `kind` + `data`.
      notifications: {
        Row: {
          id: string
          user_id: string
          kind: NotificationKind
          match_id: string | null
          event_id: string | null
          data: NotificationData
          read_at: string | null
          /** Cuándo salió al teléfono. La escribe la edge function de push. */
          pushed_at: string | null
          /**
           * El usuario lo sacó de la campana. Se oculta y no se borra: la fila
           * es la que tiene tomado el índice de "una sola vez" y evita que el
           * aviso vuelva. Ver notifications_dismiss.sql.
           */
          dismissed_at: string | null
          created_at: string
        }
        // El cliente no inserta: solo escriben los triggers. Se declara igual
        // para que el tipo de la tabla esté completo.
        Insert: {
          id?: string
          user_id: string
          kind: NotificationKind
          match_id?: string | null
          event_id?: string | null
          data?: NotificationData
          read_at?: string | null
          created_at?: string
        }
        // Lo único que el cliente puede escribir es `read_at` y `dismissed_at`
        // (GRANT por columna).
        Update: { read_at?: string | null; dismissed_at?: string | null }
        Relationships: []
      }
      // Una fila por DISPOSITIVO, no por cuenta: el mismo usuario en el celular
      // y en la compu son dos, y el endpoint del navegador es lo que las separa.
      push_subscriptions: {
        Row: {
          id: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['push_subscriptions']['Insert']>
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      delete_own_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      my_private_profile: {
        Args: Record<PropertyKey, never>
        Returns: { email: string; date_of_birth: string }[]
      }
      my_email_is_taken: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      promote_from_waitlist: {
        Args: { p_match_id: string }
        Returns: void
      }
      apply_match_points: {
        Args: { p_match_id: string }
        Returns: void
      }
      apply_cancel_penalty: {
        Args: { p_match_id: string; p_user_id: string }
        Returns: void
      }
      get_live_by_viewer_token: {
        Args: { p_token: string }
        Returns: unknown
      }
      veedor_start_match: {
        Args: { p_token: string }
        Returns: undefined
      }
      veedor_score_goal: {
        Args: { p_token: string; p_team: string; p_minute: number; p_scorer_id: string | null; p_scorer_name: string | null }
        Returns: string
      }
      veedor_undo_last_goal: {
        Args: { p_token: string }
        Returns: undefined
      }
      veedor_finish_match: {
        Args: { p_token: string }
        Returns: undefined
      }
      recalc_points_for_match: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      recompute_invitations: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      set_winner_photo: {
        Args: { p_match_id: string; p_url: string | null; p_pos: number | null }
        Returns: undefined
      }
      // Los puntos del aviso "cerró el partido" se piden en vivo en vez de
      // guardarse: cuando después llegan los votos, el número cambia.
      my_match_points: {
        Args: { p_match_ids: string[] }
        Returns: { match_id: string; points: number }[]
      }
    }
    Enums: Record<string, never>
  }
}
