/**
 * Las columnas de `users` que un jugador puede ver de otro. Pedir `*` falla: el
 * email y la fecha de nacimiento no tienen permiso de lectura (los propios salen
 * de la RPC `my_private_profile`). La lista espeja el GRANT de
 * supabase/migrations/privacy_and_roles.sql.
 */
export const USER_COLUMNS =
  'id, username, first_name, last_name, profile_photo_url, city, country, general_position, specific_position, favorite_event_id, global_points, display_name, created_at'

/** Una fila con su usuario: `match_participants`, `event_members`. */
export const WITH_USER = `*, users(${USER_COLUMNS})` as const
