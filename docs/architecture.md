# Arquitectura — Cómo está construido PlayOS

Este documento describe la arquitectura real del sistema tal como existe hoy.

---

## Stack

| Capa | Tecnología | Detalle |
|---|---|---|
| Frontend | React 18 + TypeScript | SPA, PWA-ready |
| Routing | react-router-dom v6 | BrowserRouter, rutas declarativas |
| State management | Zustand | Dos stores: `authStore`, `matchStore` |
| Forms | react-hook-form + Zod | Validación client-side |
| Styling | Tailwind CSS | Dark theme (gray-950 base), utilidades inline |
| Backend | Supabase | Auth, Postgres, Storage, Realtime, RPCs |
| Geocoding | Mapbox Places API | Autocomplete de ubicaciones |
| Build | Vite | Con alias `@/` → `src/` |
| Fechas | date-fns + locale `es` | Formateo en español |
| Iconos | lucide-react | Iconos SVG |

---

## Estructura del proyecto

```
src/
├── App.tsx                    # Router principal + auth listener
├── main.tsx                   # Entry point
├── lib/
│   └── supabase.ts            # Cliente Supabase (typed con Database)
├── store/
│   ├── authStore.ts           # Sesión, perfil del usuario, loading
│   └── matchStore.ts          # Partido activo (usado mínimamente)
├── types/
│   ├── database.types.ts      # Schema de Supabase (mantenido manualmente)
│   └── app.types.ts           # Interfaces de dominio (con joins)
├── utils/
│   ├── formations.ts          # Generación de formaciones, posiciones, autoAssign
│   ├── points.ts              # Cálculo de puntos (espejo del SQL)
│   ├── matchStats.ts          # MVP, ratings, goleadores
│   ├── eventInsights.ts       # Stats agregadas del evento ("La previa")
│   ├── attendance.ts          # Asistencia ajustada Bayesiana
│   ├── overlap.ts             # Detección de solapamiento temporal
│   ├── participants.ts        # Helpers de nombres, iniciales, fotos, edad
│   ├── formatters.ts          # Formato de fechas, tiempos, posiciones
│   ├── validation.ts          # Schemas Zod para formularios
│   └── teamFormation.ts       # assignRandomTeams (simple shuffle)
├── components/
│   ├── layout/                # ProtectedRoute, BottomNav, PageHeader, Wordmark
│   ├── match/                 # FormationBoard, LivePitch, PlayerVoting, GoalTimeline,
│   │                          # ScoreEvolution, WinnerPhoto, WinTrend, TeamRatings,
│   │                          # AttendanceInfoModal
│   ├── event/                 # EventHeader, EventSummaryTab, EventMatchesTab,
│   │                          # EventStandingsTab, EventAdminPanel, PlayerCardModal
│   ├── profile/               # BadgeList
│   ├── points/                # PointsInfoModal
│   ├── location/              # LocationAutocomplete
│   ├── pwa/                   # PWAInstallModal
│   └── ui/                    # Spinner, KpiCard, RatingBadge, RatingGauge,
│                              # RatingTimeline, Sparkline, StatRing
└── pages/
    ├── auth/                  # Login, Register, ForgotPassword, ResetPassword, CompleteProfile
    ├── home/                  # HomePage
    ├── match/                 # CreateMatch, MatchDetail, EditMatch, LiveMatch, FinalizeMatch
    ├── event/                 # CreateEvent, EventDetail, EditEvent, EventHistory
    ├── profile/               # Profile, ProfileHistory
    ├── invite/                # InvitePage
    └── veedor/                # VeedorPage
```

---

## Patrón de datos: sin backend, sin capa de servicios

PlayOS **no tiene backend propio ni capa de servicios**. Cada página/componente hace llamadas directas a Supabase:

```
Componente React
    ↓
supabase.from('tabla').select/insert/update/delete
supabase.rpc('nombre_funcion', args)
supabase.channel('nombre').on(...)
```

No hay:
- API REST propia
- Capa de servicios o repositorios
- GraphQL
- Server actions
- Edge functions propias (solo RPCs de Supabase)

**Implicaciones**:
- La lógica de negocio está dividida entre utils de TypeScript (client-side) y funciones SQL (server-side RPCs).
- Las queries complejas se construyen inline en cada componente.
- No hay caché centralizada — cada página carga sus datos al montar.

---

## Autenticación

Gestionada enteramente por Supabase Auth:

1. `App.tsx` registra un listener `onAuthStateChange` que actualiza `authStore`.
2. Al obtener sesión, hace un `setTimeout` (para evitar deadlock del auth lock) y carga el perfil de `users`.
3. `ProtectedRoute` lee `authStore`: sin sesión → login, sin perfil → complete-profile.
4. Google OAuth soportado: si el usuario no tiene fila en `users`, `userProfile` es null → se redirige a `/complete-profile`.

---

## Estado global

Zustand con dos stores mínimos:

**authStore**: `session`, `userProfile`, `loading`, y sus setters. Es el store principal. Casi todas las páginas lo consumen para obtener `session.user.id` y `userProfile`.

**matchStore**: solo `activeMatch` (un `MatchWithDetails | null`). Usado de forma muy limitada — la mayoría de las páginas cargan el partido por ID directamente de Supabase.

**No hay otros stores**. No hay store para eventos, participantes, goals, ni ratings. Todo es estado local de cada página con `useState`.

---

## Realtime

Supabase Realtime se usa en dos lugares:

1. **LiveMatchPage**: suscripción a canal `goals:{matchId}` para goles en tiempo real (INSERT).
2. **VeedorPage**: mismo canal de goles, más polling de estado del match.

No hay realtime para: lista de participantes, cambios de status, chat, notificaciones.

---

## RPCs de Supabase (lógica server-side)

| RPC | Propósito |
|---|---|
| `delete_own_account` | Elimina la cuenta del usuario autenticado |
| `my_private_profile` | Email y fecha de nacimiento propios (ver D-043) |
| `my_email_is_taken` | Alta con Google: si el email de la sesión ya es de otra cuenta |
| `promote_from_waitlist` | Promueve jugadores de waitlist a invited (no usado en frontend actual) |
| `apply_match_points` | Aplica puntos de un partido (no invocada directamente) |
| `apply_cancel_penalty` | Aplica penalización por cancelación (no invocada directamente) |
| `recalc_points_for_match` | Recalcula todos los puntos de un partido. Se llama al finalizar |
| `get_live_by_viewer_token` | Carga estado completo del partido para el veedor |
| `veedor_start_match` | Inicia partido desde veedor |
| `veedor_score_goal` | Registra gol desde veedor |
| `veedor_undo_last_goal` | Deshace último gol desde veedor |
| `veedor_finish_match` | Finaliza partido desde veedor |

---

## Navegación

- **BottomNav** fijo: 3 items — Inicio, Partido (o "En vivo" si hay match in_progress), Perfil.
- El botón central cambia dinámicamente: si hay un partido `in_progress` donde el usuario participa (o es miembro del evento), muestra un botón animado "En vivo" con link al live.
- Polling cada 45s para detectar partidos en vivo.
- **PageHeader** con botón back (navegación por historial).

---

## PWA

- Service worker básico (Vite PWA plugin inferido por el modal de instalación).
- Modal de instalación post-login con opción "No volver a mostrar" (localStorage).
- Detecta `display-mode: standalone` para no mostrar el modal si ya está instalada.
- No hay funcionalidad offline real.

---

## Patrones notables

### Queries con joins inline
Las páginas construyen queries con joins directamente: `supabase.from('match_participants').select('*, users(*)')`. Los tipos de respuesta se castean manualmente (`as unknown as Type[]`).

### Lógica duplicada client/server
El cálculo de puntos existe en `utils/points.ts` (para mostrar breakdown en UI) y en SQL (`match_player_points()`). El comentario en el código dice "si se cambia una, cambiar la otra".

### Formaciones dinámicas
No hay una lista fija de formaciones. Se generan todas las combinaciones válidas de 3 filas (DEF-MID-FWD) donde cada fila ≥ 1, para N jugadores de campo. Para equipos muy chicos (<3 de campo), se usa `autoRows` como fallback.

### Asignación automática por posición
`autoAssign` distribuye jugadores entre equipos respetando su posición preferida (goalkeeper primero, luego DEF/MID/FWD alternando entre equipos). Si no hay suficientes de un rol, toma de pools vecinos.

### Asistencia ajustada Bayesiana
En lugar de % crudo (que beneficia a quienes jugaron 1/1), usa smoothing con prior de 0.5 y C=3. Esto estabiliza el ranking con pocas muestras.

---

## Lo que NO hay en la arquitectura

- No hay SSR ni SSG
- No hay middleware ni interceptors
- No hay error boundaries de React
- No hay logging centralizado
- No hay feature flags
- No hay tests de ningún tipo
- No hay migraciones de DB en el repo (solo el schema tipado manualmente)
- No hay monorepo ni packages separados
- No hay code splitting explícito (más allá del lazy loading natural de Vite)
