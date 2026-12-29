# Data Model — Modelo de datos real

Este documento conecta los conceptos del dominio con las tablas y tipos reales del código. Fuente de verdad: `src/types/database.types.ts`.

---

## Tablas

### `users`

Identidad del jugador. Una fila por usuario registrado.

| Campo | Tipo | Notas |
|---|---|---|
| id | string (UUID) | PK, viene de Supabase Auth |
| username | string | Único, alfanumérico + `_`, 3-20 chars |
| first_name | string | |
| last_name | string | |
| email | string | **Privado** (D-043): solo por `my_private_profile()` |
| profile_photo_url | string \| null | URL de Supabase Storage |
| date_of_birth | string | YYYY-MM-DD. **Privado** (D-043) |
| city | string | |
| country | string | |
| latitude | number \| null | Geolocalización del usuario |
| longitude | number \| null | |
| general_position | enum | `goalkeeper` \| `defender` \| `midfielder` \| `forward` |
| specific_position | string \| null | No usado en UI actual |
| favorite_event_id | string \| null | FK a `events.id`, evento destacado en Home |
| global_points | number | Acumulado de todos los partidos |
| display_name | string \| null | Apodo (opcional, se muestra en vez del apellido) |
| created_at | string | |

**Lectura**: nunca `users(*)` ni `select('*')`; se usan `USER_COLUMNS` y `WITH_USER` (`src/lib/userColumns.ts`). La vista `users_with_age` quedó sin permisos para el cliente.

---

### `user_stats`

Estadísticas agregadas por jugador. Actualizada por RPCs server-side.

| Campo | Tipo | Notas |
|---|---|---|
| user_id | string | PK, FK a `users.id` |
| matches_invited | number | |
| matches_confirmed | number | |
| matches_played | number | |
| matches_cancelled | number | |
| commitment_ratio | number | 0-1 |
| average_rating | number \| null | Promedio global de valoraciones recibidas |
| last_updated_at | string | |

---

### `events`

Evento recurrente (o single). Contenedor de partidos.

| Campo | Tipo | Notas |
|---|---|---|
| id | string (UUID) | PK |
| event_name | string | |
| event_type | enum | `single` \| `recurring` |
| frequency | enum \| null | `weekly` \| `biweekly` (solo si recurring) |
| day_of_week | number \| null | 0=Domingo, 6=Sábado |
| start_time | string \| null | Hora habitual |
| main_organizer_id | string | FK a `users.id` |
| is_active | boolean | |
| location_name | string \| null | |
| location_address | string \| null | |
| location_lat | number \| null | |
| location_lng | number \| null | |
| place_id | string \| null | Mapbox place_id |
| confirm_cutoff_hours | number | Horas antes del partido para confirmar |
| created_at | string | |

---

### `event_members`

Membresía de usuarios en eventos.

| Campo | Tipo | Notas |
|---|---|---|
| id | string (UUID) | PK |
| event_id | string | FK a `events.id` |
| user_id | string | FK a `users.id` |
| role | enum | `member` \| `admin` |
| points | number | Puntos acumulados dentro del evento |
| status | enum | `active` \| `invited` \| `left` |
| joined_at | string | |

**Constraint implícito**: unique en `(event_id, user_id)` — usado con `onConflict` en upserts.

---

### `matches`

Partido individual. Puede o no pertenecer a un evento.

| Campo | Tipo | Notas |
|---|---|---|
| id | string (UUID) | PK |
| event_id | string \| null | FK a `events.id` (null = partido suelto) |
| sport | string | Default `'football'`, no configurable en UI |
| match_date | string | YYYY-MM-DD |
| start_time | string | HH:MM:SS |
| estimated_duration_minutes | number | 15-300 |
| location_* | varios | Misma estructura que events |
| total_slots | number | Cupos totales (2-50) |
| status | enum | `created` → `full` → `in_progress` → `finished` / `cancelled` |
| created_by | string | FK a `users.id` (organizador) |
| started_at | string \| null | Timestamp de inicio real |
| finished_at | string \| null | Timestamp de finalización |
| duration_played_seconds | number \| null | Calculado al finalizar |
| invite_token | string \| null | Token para link de invitación |
| viewer_token | string \| null | Token para link de veedor |
| winning_team | enum \| null | `A` \| `B` \| `draw` |
| final_score | string \| null | Ej: "3-1" (manual override) |
| formation_a | string \| null | Ej: "2-3-1" |
| formation_b | string \| null | |
| team_a_name | string \| null | Nombre personalizado |
| team_b_name | string \| null | |
| winner_photo_url | string \| null | Foto del equipo ganador |
| winner_photo_pos | number \| null | Posición de la foto |
| confirm_cutoff_hours | number | Hereda del evento o se configura |
| teams_confirmed_at | string \| null | Cuándo un admin confirmó los equipos (null = todavía es previa) |
| teams_confirmed_by | string \| null | FK a `users.id`, quién los confirmó |
| created_at | string | |

**Ciclo de vida del status**:
```
created → full (cuando confirmed == total_slots)
created/full → in_progress (handleStartMatch o veedor_start_match)
in_progress → finished (handleFinalize o veedor_finish_match)
created/full → cancelled (handleCancel)
```

**Ciclo de armado de equipos**:
```
sin confirmar (teams_confirmed_at = null)
  -> la cancha muestra una PREVIA equilibrada, calculada en el cliente y NO
     persistida; se recalcula sola a medida que confirman jugadores.
     La ven los confirmados y los admins.
confirmada por un admin ("Confirmar equipos")
  -> se persisten match_participants.team/slot_index + formaciones,
     se setea teams_confirmed_at/by, y solo los admins pueden editarla.
     Si después cambia el plantel, NO se re-equilibra sola: se avisa al admin.
```
La previa es **determinista** (`utils/teamBalance.ts`, sin `Math.random`, semilla derivada de `match.id`): todos los que miran el partido ven exactamente los mismos equipos sin necesidad de escribir en la base.

La transición `created ↔ full` se maneja server-side vía la RPC `recompute_invitations` (`SECURITY DEFINER`), que el cliente llama tras confirmar/cancelar y al reconverger. Antes vivía en el frontend (`recomputeInvitations`); se movió a plpgsql para poder cerrar las escrituras ajenas con RLS.

---

### `match_participants`

Relación entre jugadores y partidos.

| Campo | Tipo | Notas |
|---|---|---|
| id | string (UUID) | PK |
| match_id | string | FK a `matches.id` |
| user_id | string \| null | FK a `users.id`. Null = guest |
| guest_name | string \| null | Nombre del invitado sin cuenta |
| role_in_match | enum | `player` \| `organizer` \| `both` |
| attendance_status | enum | `invited` \| `confirmed` \| `declined` \| `absent` \| `waitlist` |
| team | enum \| null | `A` \| `B` (asignado al armar equipos) |
| slot_index | number \| null | Posición en la formación |
| late_cancel | boolean | True si canceló a menos de 12h |
| data_removed | boolean | Para GDPR/cleanup |
| created_at | string | |

**Guests**: `user_id = null`, `guest_name` contiene el nombre. Los guests pueden jugar y anotar goles pero no pueden votar ni ser votados, y no se les calculan puntos ni asistencia.

**Ciclo de attendance_status**:
```
invited → confirmed (si hay cupo)
invited → waitlist (si no hay cupo)
invited → declined
confirmed → declined (late_cancel si <12h)
waitlist → invited (cuando se libera cupo, via RPC recompute_invitations)
confirmed → absent (marcado al finalizar por el organizador)
```

---

### `goals`

Goles registrados durante un partido.

| Campo | Tipo | Notas |
|---|---|---|
| id | string (UUID) | PK |
| match_id | string | FK a `matches.id` |
| team | enum | `A` \| `B` |
| minute | number \| null | Minuto del gol |
| scorer_id | string \| null | FK a `users.id` (jugador registrado) |
| scorer_name | string \| null | Para guests o goles sin asignar |
| created_at | string | |

---

### `player_ratings`

Valoraciones entre jugadores post-partido.

| Campo | Tipo | Notas |
|---|---|---|
| id | string (UUID) | PK |
| match_id | string | FK a `matches.id` |
| rater_id | string | FK a `users.id` (quien vota) |
| rated_user_id | string | FK a `users.id` (quien recibe el voto) |
| rating | number | 1-5 |
| created_at | string | |

**Reglas de negocio** (en código, no en DB constraints):
- Solo jugadores registrados y confirmados votan y son votados.
- Un votante debe valorar a todos los demás o a ninguno.
- Al re-votar se eliminan las filas previas y se insertan nuevas.

---

### `badges`

Insignias de usuario.

| Campo | Tipo | Notas |
|---|---|---|
| id | string (UUID) | PK |
| user_id | string | FK a `users.id` |
| badge_type | enum | `regular_player` \| `always_present` \| `recurring_organizer` |
| created_at | string | |

La lógica de asignación de badges no está visible en el frontend — presumiblemente server-side.

---

### `places`

Cache de lugares de Mapbox.

| Campo | Tipo | Notas |
|---|---|---|
| id | string (UUID) | PK |
| mapbox_id | string | ID de Mapbox Places |
| name | string \| null | |
| address | string | |
| lat | number | |
| lng | number | |
| created_at | string | |

---

## Relaciones clave (grafo simplificado)

```
users ──1:N──► event_members ◄──N:1── events
users ──1:N──► match_participants ◄──N:1── matches ──N:1──► events (opcional)
users ──1:N──► player_ratings (como rater)
users ──1:N──► player_ratings (como rated)
users ──1:N──► badges
users ──1:1──► user_stats
matches ──1:N──► goals
matches ──1:N──► match_participants
```

---

## Tipos de aplicación (`app.types.ts`)

Interfaces que extienden las tablas con datos de joins:

| Tipo | Descripción |
|---|---|
| `MatchParticipantWithUser` | `match_participants` + `users: UserProfile \| null` |
| `EventMember` | `event_members` + `users: UserProfile` |
| `MatchWithDetails` | Fila completa de `matches` tipada |
| `EventWithDetails` | Fila completa de `events` tipada |
| `UserProfile` | Fila de `users` (sin stats) |
| `UserStats` | Fila de `user_stats` |

---

## Datos calculados (no en tablas)

Estos valores se calculan en el frontend y nunca se persisten:

- **Asistencia ajustada**: `(played + 3*0.5) / (committed + 3)` — calculada en `utils/attendance.ts` con datos de `match_participants`.
- **Fuerza del jugador y equipos equilibrados**: `utils/teamBalance.ts`, a partir del historial del evento que carga `utils/eventInsights.ts`. Combina valoración (40%), puntos por partido (25%), goles por partido (15%), % de victorias (10%) y asistencia (10%), con suavizado bayesiano y cascada evento → global → neutro del grupo. Nunca se persiste la fuerza; sí el reparto, al confirmarlo un admin.
- **Formaciones válidas**: generadas dinámicamente en `utils/formations.ts` según cantidad de jugadores.
- **Score del partido en vivo**: conteo de filas en `goals` por equipo.
- **MVP y ratings revelados**: calculados en `utils/matchStats.ts` a partir de `player_ratings`.
- **Top scorers**: calculados en `utils/matchStats.ts` a partir de `goals`.
- **Event insights**: calculados en `utils/eventInsights.ts` con queries a `matches`, `goals`, `player_ratings`, `event_members`.
