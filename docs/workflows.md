# Workflows — Flujos reales y críticos

Este documento describe los flujos tal como están implementados en el código, paso a paso, con las tablas y funciones que intervienen.

---

## 1. Crear partido de evento (flujo completo)

**Actor**: Organizador (admin del evento).
**Entry point**: `/matches/new?event_id=X` o seleccionando evento en el formulario.

### Pasos

1. **Formulario** (`CreateMatchPage`): fecha, hora, duración, ubicación (precargada del evento), cupos, cutoff hours (precargado del evento). Una ubicación editada a mano no la vuelve a pisar el evento. Al salir de la dirección, `findPlaceName()` completa el nombre con Google Places; sin resultado va "Cancha de fútbol".
2. **Validación de overlap**: si "Voy a jugar" está activo, `findConfirmedOverlap()` busca otros partidos confirmados del organizador que se solapen temporalmente. Si hay conflicto → error, no se crea.
3. **Insert match**: `supabase.from('matches').insert({...})`.
4. **Auto-participación**: si "Voy a jugar", insert en `match_participants` con `role_in_match: 'both'`, `attendance_status: 'confirmed'`.
5. **Auto-invitación de miembros del evento**:
   - Carga partidos finalizados del evento para calcular asistencia histórica.
   - Carga `match_participants` de esos partidos para obtener `played` vs `total` por usuario.
   - Calcula asistencia ajustada Bayesiana por cada miembro.
   - Carga miembros activos del evento (excluyendo al organizador).
   - Ordena por asistencia ajustada DESC, luego apellido ASC.
   - Determina el corte: si `sorted[availableSlots-1]` tiene X% de asistencia, todos los que tienen ≥X% quedan como `invited`, el resto como `waitlist`.
   - Insert masivo en `match_participants`.
6. **Redirect** a `/matches/{id}`.

### Tablas tocadas
`matches` (insert), `match_participants` (insert ×N), `event_members` (select), `matches` (select finalizados).

---

## 2. Confirmación / Rechazo de asistencia

**Actor**: Jugador invitado.
**Entry point**: `MatchDetailPage`, botones Confirmar/Rechazar.

### Confirmar

1. Cuenta confirmados actuales.
2. Si hay cupo → status `confirmed`. Si no → `waitlist`.
3. Si va a quedar `confirmed` → `findConfirmedOverlap()`. Si hay conflicto → error, no confirma.
4. Update `match_participants.attendance_status`.
5. Si es partido de evento → upsert en `event_members` para asegurar que sea miembro activo.
6. Si es partido de evento → `recomputeInvitations()` redistribuye invited/waitlist.
7. Recarga participantes.

### Rechazar

1. Si estaba `confirmed` y faltan <12h para el partido → `late_cancel: true`.
2. Update `match_participants` con `attendance_status: 'declined'`, `late_cancel`.
3. Si es partido de evento → `recomputeInvitations()`.
4. Recarga participantes.

### recomputeInvitations (redistribución)

Solo aplica a partidos de evento. Lógica en `MatchDetailPage.recomputeInvitations()`:

1. Cuenta confirmados.
2. Calcula slots disponibles = `total_slots - confirmed`.
3. Toma pool de `invited` + `waitlist`.
4. Si el match tiene `confirm_cutoff_hours` y el partido es en menos de ese plazo → ordena pool por asistencia ajustada DESC (los mejores tienen prioridad).
5. Determina corte con empates (como en la creación).
6. Los que quedan arriba del corte → `invited`, los demás → `waitlist`.
7. Batch update.

---

## 3. Partido en vivo (flujo del organizador)

**Actor**: Organizador desde la app.
**Entry point**: `MatchDetailPage` → botón "Iniciar partido" → redirect a `/matches/:id/live`.

### Inicio

1. `handleStartMatch()`: update `matches.status = 'in_progress'`, `started_at = now()`.
2. Redirect a `LiveMatchPage`.

### Durante el partido

1. **Cronómetro**: `setInterval` cada 1s calculando `Date.now() - started_at`.
2. **Registrar gol**: insert en `goals` con `match_id`, `team`, `minute` (calculado del cronómetro), `scorer_id` o `scorer_name`.
3. **Realtime**: canal `goals:{matchId}` con listener INSERT → actualiza lista de goles.
4. **Deshacer gol**: delete del último gol por `created_at` DESC.
5. **UI en vivo**: `LivePitch` muestra jugadores en posición, `WinTrend` muestra evolución de la diferencia.

### Finalización

1. Botón "Finalizar" → redirect a `/matches/:id/finalize`.
2. **FinalizeMatchPage paso 1**: muestra score calculado (count goals por equipo), permite override. Selección de ganador. Marcar ausentes.
3. Al confirmar:
   - Update ausentes: `match_participants.attendance_status = 'absent'`.
   - Update match: `status = 'finished'`, `winning_team`, `final_score`, `duration_played_seconds`, `finished_at`.
   - RPC `recalc_points_for_match(p_match_id)`: recalcula puntos para todos los participantes.
4. **Paso 2 (ratings)**: `PlayerVoting` component. El organizador vota 1-5 estrellas a cada jugador.
5. **Paso 3 (next match)**: si es evento recurrente, ofrece crear el próximo partido con fecha pre-calculada.

---

## 4. Flujo del veedor

**Actor**: Persona externa (sin cuenta), accede por link `/veedor/:token`.
**Entry point**: link compartido con `viewer_token`.

### Pasos

1. `get_live_by_viewer_token(token)` → carga match, participants, goals.
2. Si el partido no está `in_progress`, muestra botón "Comenzar el partido".
3. `veedor_start_match(token)` → cambia status a `in_progress`, setea `started_at`.
4. **Durante**: igual que live pero operado por RPCs:
   - `veedor_score_goal(token, team, minute, scorer_id, scorer_name)` → insert goal, retorna goal ID.
   - `veedor_undo_last_goal(token)` → delete último gol.
   - Realtime sincroniza los cambios.
5. `veedor_finish_match(token)` → marca `finished`.
6. Post-finish, el veedor no hace ratings ni next-match (eso lo hace el organizador desde la app).

---

## 5. Votación post-partido

**Actor**: Cualquier jugador registrado y confirmado.
**Entry points**: `FinalizeMatchPage` (paso 2) o `MatchDetailPage` (sección de votación en partido finished).

### Reglas

- Solo jugadores con `user_id != null` y `attendance_status = 'confirmed'` votan y son votados.
- Guests están excluidos completamente.
- Debe votar a **todos** los demás o a **ninguno**. No se permite parcial.
- Escala 1-5 estrellas.
- Ventana: 24h post-`finished_at`.

### Flujo

1. Muestra lista de jugadores con selector de estrellas.
2. Si voto parcial → mensaje de warning, botón deshabilitado.
3. Al confirmar:
   - Delete `player_ratings` previas del votante para este match.
   - Insert nuevas filas (una por jugador votado).
4. Puede editar: re-abre `PlayerVoting` con `existingVotes` pre-cargadas.
5. Puede eliminar: "Quitar mis votos" → delete all.

### Revelación de resultados

`ratingsRevealed(rows, eligible)`: solo cuando `votersCount / eligible > 0.5`.

Si se revelan:
- MVP(s): mayor promedio, empate a 3 decimales → co-MVPs.
- Rating promedio por jugador.
- Breakdown en `TeamRatings`.

---

## 6. Invitación por link

**Actor**: Jugador (registrado o no).
**Entry point**: `/invite/:token`.

### Flujo

1. Si no está autenticado → pantalla con botón "Iniciar sesión" (redirect back al invite).
2. Busca match por `invite_token`.
3. Si el partido es de evento → valida que el usuario sea `event_members.status = 'active'`. Si no → error.
4. `findConfirmedOverlap()` → si hay conflicto → error.
5. Upsert en `match_participants`: `attendance_status = 'confirmed'`, `onConflict: 'match_id,user_id'`.
6. Muestra "¡Te uniste!" con botón "Ver partido".

---

## 7. Registro de usuario

**Actor**: Nuevo usuario.
**Entry points**: `/register` (formulario) o `/complete-profile` (post Google OAuth).

### Registro estándar

1. Validación Zod: username (3-20, alfanumérico+_), nombre, apellido, email, password (6+), fecha nacimiento, ciudad, país, posición.
2. `supabase.auth.signUp({ email, password })`.
3. Insert en `users` con todos los campos.
4. Auth listener detecta sesión → carga perfil → redirect a Home.

### Google Sign-In + Complete Profile

1. `supabase.auth.signInWithOAuth({ provider: 'google' })`.
2. Auth callback → sesión existe pero `users` row no → `userProfile = null`.
3. `ProtectedRoute` detecta `!userProfile` → redirect a `/complete-profile`.
4. Formulario con campos: username, nombre, apellido, fecha nacimiento, ciudad, país, posición.
5. Insert en `users` con `id = session.user.id`.

---

## 8. Gestión de evento

### Crear evento

1. Formulario: nombre, frecuencia, día, hora, cutoff.
2. Insert en `events`.
3. Insert en `event_members` con `role: 'admin'`, `status: 'active'`.
4. Redirect a `/events/:id`.

### Invitar miembros

1. Búsqueda por username en `EventAdminPanel`.
2. Insert en `event_members` con `status: 'invited'`.
3. El invitado ve la invitación en Home y puede aceptar (update `status = 'active'`).

### Eliminar miembro

1. Admin puede eliminar miembros.
2. Update `event_members.status = 'left'`.

### Marcar como favorito

1. Toggle star en EventDetailPage.
2. Update `users.favorite_event_id`.
3. Aparece en Home como card destacado.
