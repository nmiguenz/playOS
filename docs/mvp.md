# MVP — Lo que existe hoy

Este documento describe **exclusivamente** las funcionalidades implementadas y funcionales en el código actual de PlayOS. No incluye planes futuros, conceptos del domain-model que aún no tienen código, ni funcionalidades parciales.

Última actualización basada en: revisión completa del codebase (`src/`).

---

## Identidad y acceso

- **Registro** con email/password: username (único, alfanumérico + guión bajo), nombre, apellido, fecha de nacimiento, ciudad, país, posición general (goalkeeper/defender/midfielder/forward). Validado con Zod.
- **Login** por username o email + password. El username lo resuelve la edge function `login-with-username`, sin mostrar el email.
- **Google Sign-In**: autenticación OAuth. Si el usuario no tiene fila en `users`, se redirige a `/complete-profile` para completar los campos obligatorios.
- **Forgot / Reset password**: flujo estándar de Supabase Auth con página dedicada.
- **Protección de rutas**: `ProtectedRoute` verifica sesión activa y perfil existente. Sin sesión → `/login`. Con sesión pero sin perfil → `/complete-profile`.
- **Delete account**: RPC `delete_own_account` (server-side).

---

## Home (`/`)

- Saludo con nombre o display_name del usuario.
- **Partidos próximos**: lista de partidos donde el usuario está invited/confirmed, fecha futura, no finalizados/cancelados/en_progress.
- **Partidos en vivo**: partidos con status `in_progress` donde el usuario participa. Botón directo al live.
- **Evento favorito**: si el usuario tiene `favorite_event_id`, muestra card del evento con acceso rápido y próximo partido.
- **Invitaciones a eventos**: cards para aceptar invitaciones pendientes (status `invited` en `event_members`).
- **Partidos sin cerrar**: partidos creados por el usuario con fecha pasada y status `created`/`full`. Opciones: "Sí, completar" (pasa a `in_progress` y redirige a `/finalize`) o "No, cancelar".
- **Modal PWA**: se muestra una vez post-login (controlado por `sessionStorage` + `localStorage` para "No volver a mostrar"). Solo si no está en modo standalone.

---

## Matches (Partidos)

### Crear partido (`/matches/new`)

- Campos: fecha, hora, duración (15–300 min), ubicación (con autocomplete de Google Places; al editar la dirección el nombre de la cancha se busca solo, ver `utils/placeName.ts`), cupos totales (2–50), horas de espera para invitados (cutoff), evento opcional.
- El organizador elige si va a jugar (checkbox "¿Vas a jugar?").
- Si se asocia a un evento: precarga ubicación y cutoff del evento, auto-invita a los miembros activos del evento ordenados por **asistencia ajustada (Bayesiana)**. Los top por asistencia quedan como `invited`, el resto como `waitlist`. Si el jugador en la posición del corte empata con otros en %, todos los empatados quedan como `invited`.
- Validación de overlap: si el organizador va a jugar, bloquea si se solapa con otro partido confirmado.
- Creación inserta en `matches` + `match_participants` (si juega) + invitaciones masivas (si evento).

### Detalle del partido (`/matches/:id`)

Es la página más compleja (1800 líneas). Funcionalidades:

- **Info del partido**: fecha, hora, duración, ubicación (link a Google Maps), status, cupos.
- **Sección "La previa"** (solo partidos de evento, status created/full, con confirmados): carga `EventInsights` con goleadores históricos, figuras (rating promedio con mínimo 3 votos), últimos 5 resultados, puntos del evento por jugador, rating promedio por jugador. Muestra "Balance" entre equipos si están armados.
- **Lista de jugadores**: agrupados por attendance_status (confirmed → invited → waitlist → declined → absent). Para cada uno muestra nombre, posición, indicador de asistencia ajustada, y para partidos de evento el rating histórico.
- **Invitar jugadores**: búsqueda por username (debounced), con validación de que no esté ya en el partido. También invitación de **invitados guest** (sin cuenta).
- **Link de invitación**: genera y copia link con `invite_token`.
- **Link de veedor**: genera y copia link con `viewer_token`.
- **Confirmar / Rechazar asistencia**: con validación de overlap temporal. Si rechaza estando confirmado a menos de 12h → `late_cancel: true`. Al confirmar un partido de evento, auto-crea `event_members` row si no existe.
- **Recomputar invitaciones**: cuando alguien cancela/confirma en partido de evento, redistribuye invited/waitlist según asistencia ajustada y cutoff temporal.
- **Editar cupos**: inline, el organizador puede cambiar `total_slots`.
- **Formación y equipos**: toggle para mostrar `FormationBoard`. Formaciones generadas dinámicamente (DEF-MID-FWD) según tamaño de equipo. Asignación automática de jugadores por posición preferida (`autoAssign`). Drag & drop visual de jugadores en la cancha.
- **Iniciar partido**: cambia status a `in_progress`, registra `started_at`.
- **Cancelar partido**: cambia status a `cancelled`.
- **Post-partido (status finished)**: muestra resultado, duración jugada, goles con timeline, foto del ganador, evolución del score, tabla de ratings por equipo, MVP(s), goleadores, breakdown de puntos por jugador.
- **Compartir resumen (status finished)**: `ShareCard` genera una card 1080×1920 (formato story) con marcador, pechera y nombre de cada equipo, fecha y cancha, figura, goleadores y la foto del partido si hay. Se muestra en una vista previa 9:16 antes de mandarla y sale por `navigator.share()`, con descarga como alternativa. Sin librerías: SVG rasterizado en canvas (ver D-042).
- **Contexto de la convocatoria**: la tarjeta de situación propia y la lista de jugadores muestran el puesto en el ranking de asistencia del evento ("puesto 3 de 26", `utils/attendanceRank.ts`), y la sección de votación dice cuántos votos faltan para revelar la figura (`votesToReveal`).
- **Votación de jugadores**: componente `PlayerVoting` integrado. Solo jugadores registrados y confirmados pueden votar y ser votados. Ventana de 24h post-finalización. Sistema 1-5 estrellas. Debe votar a todos o a ninguno. Puede editar/eliminar votos. Los resultados se revelan solo cuando >50% de elegibles votaron.

### Partido en vivo (`/matches/:id/live`)

- Cronómetro en tiempo real desde `started_at`.
- Cancha visual (`LivePitch`) con jugadores posicionados según formación y slot.
- Marcador en vivo actualizado por Supabase Realtime (channel `goals:{matchId}`).
- Registro de goles: el organizador puede anotar gol para equipo A o B, asignar goleador (registered o guest), registrar minuto.
- Deshacer último gol.
- Tabla de goleadores del partido.
- `WinTrend`: gráfico de evolución de la diferencia de goles.
- Botón "Finalizar" → redirige a `/matches/:id/finalize`.
- **Control de acceso**: solo organizador, jugadores confirmados, o miembros activos del evento.

### Finalizar partido (`/matches/:id/finalize`)

Flujo de 3 pasos:

1. **Finalize**: muestra score calculado de los goles registrados. Permite override manual del score y selección de ganador (A/B/Empate). Marcar ausentes entre los confirmados. Al confirmar: actualiza match a `finished`, registra `duration_played_seconds`, `finished_at`, y ejecuta `recalc_points_for_match`.
2. **Ratings**: el organizador vota a los jugadores (PlayerVoting).
3. **Next match** (solo admin de evento recurrente): ofrece crear el próximo partido con fecha calculada según día y frecuencia del evento.

### Editar partido (`/matches/:id/edit`)

- Permite modificar fecha, hora, duración, ubicación, cupos total, cutoff hours.

### Veedor (`/veedor/:token`)

- Acceso público sin autenticación, por `viewer_token`.
- Puede: iniciar partido, registrar goles (con selección de goleador), deshacer último gol, finalizar partido.
- Opera vía RPCs: `veedor_start_match`, `veedor_score_goal`, `veedor_undo_last_goal`, `veedor_finish_match`.
- Usa `get_live_by_viewer_token` para cargar estado.
- Realtime para sincronizar goles.
- Muestra cancha visual, marcador, cronómetro, tabla de goleadores.

---

## Events (Eventos)

### Crear evento (`/events/new`)

- Campos: nombre, frecuencia (weekly/biweekly), día de la semana, hora opcional, cutoff hours.
- El creador queda como `main_organizer_id` y se agrega como `event_members` con role `admin`.

### Detalle del evento (`/events/:id`)

Tres tabs:

- **Resumen** (`EventSummaryTab`): partidos finalizados totales, goles totales, promedio de goles, distribución de resultados (A/Empate/B), top goleadores del evento.
- **Partidos** (`EventMatchesTab`): lista de partidos del evento, con status, fecha, resultado. Link a cada partido.
- **Posiciones** (`EventStandingsTab`): tabla de posiciones con columnas: jugador, PJ, PG, PE, PP, asistencia (played/invited), rating promedio, puntos del evento.

Panel admin:

- **PlayerCardModal**: card detallada de un miembro con stats del evento.
- **EventAdminPanel**: buscar e invitar usuarios, eliminar miembros, administrar roles.
- **Marcar evento favorito** (star): actualiza `favorite_event_id` del usuario.
- **Abandonar evento**.

### Editar evento (`/events/:id/edit`)

- Modificar nombre, frecuencia, día, hora, ubicación, cutoff.
- Desactivar evento.

### Historial del evento (`/events/:id/history`)

- Lista completa de partidos del evento con resultados.

---

## Perfil (`/profile`, `/profile/:username`)

- Foto, nombre, username, display_name, ciudad, país, edad (calculada), posición.
- **Stats** (de `user_stats`): partidos jugados, confirmados, invitados, cancelados, commitment ratio, rating promedio.
- **Badges**: `regular_player`, `always_present`, `recurring_organizer`.
- **Puntos globales** (`global_points`).
- **KPI Cards** con Sparklines y StatRings visuales.
- **RatingTimeline** y **RatingGauge**: evolución y gauge del rating.
- **Editar perfil**: cambiar display_name, nombre, apellido, posición, ciudad, país, foto (upload a Supabase Storage).
- **Historial** (`/profile/history`, `/profile/:username/history`): lista de partidos jugados con resultados.
- **Cerrar sesión**, **Eliminar cuenta** (con confirmación).

---

## Sistema de puntos

Implementado en `utils/points.ts` (espejado con SQL `match_player_points()`):

| Concepto | Puntos |
|---|---|
| Asistencia (confirmed) | +3 |
| Victoria | +2 |
| Empate | +1 |
| Goleador del partido (max goles, empate → todos) | +1 |
| MVP (mejor rating) | +1 |
| Ausente (confirmed pero no jugó) | -3 |
| Late cancel (<12h, estando confirmed) | -2 |

Los puntos se recalculan vía `recalc_points_for_match` (RPC) al finalizar. Afectan tanto `event_members.points` como `users.global_points`.

---

## Sistema de ratings

- Escala 1–5 estrellas.
- Solo jugadores registrados y confirmados pueden votar y ser votados (guests excluidos).
- Cada votante debe valorar a todos o a ninguno (no parcial).
- Puede editar o eliminar sus votos dentro de las 24h post-finalización.
- Los resultados (promedios, MVP) se revelan solo cuando >50% de elegibles votaron.
- **MVP**: mayor promedio. Si empatan (redondeado a 3 decimales), son co-MVPs.
- Los ratings alimentan `user_stats.average_rating` y aparecen en la tabla de posiciones del evento.

---

## Asistencia ajustada (Bayesiana)

Implementado en `utils/attendance.ts`:

```
score = (played + C * P) / (committed + C)
```

Con C=3, P=0.5. Efecto: un 1/1 (100%) no le gana a un 9/10, y un nuevo jugador arranca en ~0.5 (neutro). Se usa para ordenar invitaciones automáticas y para mostrar indicadores en la lista de jugadores.

---

## Invitación por link (`/invite/:token`)

- Acceso público (redirige a login si no autenticado, con redirect back).
- Muestra info del partido.
- Si el partido es de evento, valida que el usuario sea miembro activo.
- Valida overlap temporal antes de unirse.
- Upsert en `match_participants` con status `confirmed`.

---

## Ubicación

- `LocationAutocomplete`: integración con Mapbox Places API para autocompletar direcciones.
- Se almacena en `matches` y `events`: `location_name`, `location_address`, `location_lat`, `location_lng`, `place_id`.
- Tabla `places` para cache de lugares (con `mapbox_id`).

---

## Infraestructura técnica

- **No hay backend propio**: toda la lógica server-side son RPCs y policies de Supabase.
- **No hay notificaciones push** implementadas.
- **No hay sistema de notificaciones in-app**.
- **No hay chat ni mensajería**.
- **No hay integración con calendario externo**.
- **No hay modo offline** (más allá del service worker base de PWA).
- **No hay tests** en el codebase entregado.
- **No hay CI/CD** visible en el repo.
- **No hay i18n**: todo hardcodeado en español.

---

## Qué NO existe (mencionado en docs conceptuales pero no implementado)

- Torneos, ligas, temporadas
- Equipos permanentes (solo equipos de partido: A y B)
- Clubes
- Scouting, sistema de oportunidades
- IA o recomendaciones inteligentes
- Multi-deporte real (el campo `sport` existe pero todo el UI es fútbol)
- Notificaciones de ningún tipo
- Monetización
- Analytics dashboard
- API pública
