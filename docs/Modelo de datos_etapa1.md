# Modelo de datos

Status: Complete

# MVP - Etapa 1

*(Fundacional · Escalable · Industry-standard)*

Este modelo define **cómo representamos la realidad del deporte amateur hoy**, sin sobrecargar el sistema ni anticiparnos a etapas futuras.

No busca optimizar rendimiento todavía.

Busca **ordenar, retener y capturar señales reales**.

---

## 👤 USERS

### Propósito

Identidad del usuario y base de su perfil deportivo digital.

### Campos

- `id` (PK)
- `username` (unique, humano, compartible)
- `first_name`
- `last_name`
- `email`
- `profile_photo_url` (nullable)
- `date_of_birth`
- `age` *(derivado, no editable)*
- `city`
- `country`
- `latitude` (nullable)
- `longitude` (nullable)
- `general_position`
    - goalkeeper
    - defender
    - midfielder
    - forward
- `specific_position` (nullable)
    - CB, LB, RB, DM, etc.
- `created_at`

### Reglas

- ❌ No existe un rol fijo (player / organizer)
- 📍 Ubicación manual en Etapa 1, geo-ready a futuro
- 🧠 La posición evoluciona con la edad

---

## 📊 USER_STATS *(tabla derivada / materializada)*

### Propósito

Optimizar lecturas frecuentes sin recalcular constantemente.

### Campos

- `user_id` (PK / FK → USERS)
- `matches_invited`
- `matches_confirmed`
- `matches_played`
- `matches_cancelled`
- `commitment_ratio` *(0–1)*
- `average_rating`
- `last_updated_at`

### Reglas

- ❌ NO es fuente de verdad
- ✅ Se recalcula async (post-match o cron)
- 📈 Crece por etapas (se le agregan campos con el tiempo)

---

## 📅 EVENTS

### Propósito

Representar el **hábito** o la intención recurrente.

Ej: “Fútbol martes 20hs”.

### Campos

- `id` (PK)
- `event_name`
- `event_type`
    - single
    - recurring
- `frequency` (nullable)
    - weekly
    - biweekly
- `day_of_week` (nullable)
- `start_time` (nullable)
- `main_organizer_id` (FK → USERS)
- `is_active` (boolean)
- `created_at`

### Reglas

- Un EVENT puede existir sin MATCH
- EVENT es opcional
- EVENT no genera partidos automáticamente en Etapa 1

---

## ⚽ MATCHES

### Propósito

El **hecho real**: un partido ocurrió (o se canceló).

### Campos

- `id` (PK)
- `event_id` (nullable, FK → EVENTS)
- `sport`
- `match_date`
- `start_time`
- `estimated_duration_minutes`
- `location_name`
- `total_slots`
- `status`
    - created
    - full
    - in_progress
    - finished
    - cancelled
- `created_by` (FK → USERS)
- `created_at`

### Resultado (post-partido)

- `winning_team`
    - A
    - B
    - draw
- `final_score` (nullable, text)

## 🧠 Cómo pensar EVENTS vs MATCHES (modelo mental)

### ⚽ MATCH = el hecho

> “Este partido se jugó (o no) este día, a esta hora.”
> 

Es **atómico**, concreto, no se repite.

---

### 📅 EVENT = la intención / hábito

> “Jugamos todos los martes”
> 
> 
> “Este grupo suele organizar partidos”
> 

Es **abstracto**, puede o no materializarse.

---

## ❓ Entonces… ¿un partido aislado entra en EVENTS?

### Caso A — Partido único, aislado

Ejemplo:

- Partido solidario
- Picado ocasional
- Partido espontáneo

👉 **NO necesita EVENT**

```
MATCH
event_id = NULL

```

Y está perfecto así.

---

### Caso B — Partido recurrente

Ejemplo:

- “Fútbol martes 20hs”
- “Básquet viernes”

👉 **SÍ necesita EVENT**

```
EVENT → MATCH → MATCH → MATCH

```

---

## ✅ Regla definitiva del modelo (esta es la que importa)

> Todos los MATCHES pueden existir solos.
Solo algunos MATCHES pertenecen a un EVENT.
> 

Nunca al revés.

---

## 🧩 Por qué NO conviene meter todo en EVENTS

Si obligás a que todo pase por EVENT:

- Aumentás fricción al crear un partido
- Complicás el MVP
- Forzás al usuario a pensar en recurrencia cuando no la hay
- Rompés el flujo espontáneo

👉 Y eso **mata adopción temprana**.

---

## 🧭 Impacto positivo de este diseño

- UX simple:
    - “Crear partido” → 1 paso
    - “Crear evento recurrente” → opcional
- Modelo mental natural
- Datos limpios
- Escala perfecta a futuro

---

## 🧠 Frase de arquitecto (para que quede grabada)

> El partido es realidad.
El evento es intención.
Nunca obligues a la realidad a parecer intención.
> 

---

## 🧑‍🤝‍🧑 MATCH_PARTICIPANTS

### Propósito

Vincular usuarios con partidos y capturar comportamiento.

### Campos

- `id` (PK)
- `match_id` (FK → MATCHES)
- `user_id` (FK → USERS)
- `role_in_match`
    - player
    - organizer
    - both
- `attendance_status`
    - invited
    - confirmed
    - declined
    - absent
- `team`
    - A
    - B
- `created_at`

### Regla clave

> El rol no es identidad, es contexto.
> 

---

## ⭐ PLAYER_RATINGS

### Propósito

Capturar señales subjetivas de rendimiento sin conflicto.

### Campos

- `id` (PK)
- `match_id` (FK → MATCHES)
- `rated_user_id` (FK → USERS)
- `rating` *(1–5)*
- `created_at`

### Reglas

- Anónimo
- No público
- Uso estadístico agregado

---

## 🧠 Cómo se actualiza (sin dolor)

### Estrategia simple (MVP-friendly)

- Se recalcula:
    - al finalizar un partido
    - o por job async (cron)
- No en cada lectura
- No en cada click

---

### Ejemplo real

> Usuario convocado a 10 partidos
> 
> 
> Confirma 9
> 
> Juega 8
> 

Se guarda:

```
partidos_convocados = 10
partidos_confirmados = 9
partidos_jugados = 8
compromiso_ratio = 0.9

```

Y listo.

La app **lee directo**.

---

## ⭐ PLAYER_RATINGS — mismo criterio

- Fuente de verdad → PLAYER_RATINGS
- Lectura frecuente → `rating_promedio` en USER_STATS

---

## ⚽ GOALS *(opcional)*

### Propósito

Registrar eventos simples del partido.

### Campos

- `id` (PK)
- `match_id` (FK → MATCHES)
- `team`
    - A
    - B
- `minute` (nullable)
- `created_at`

---

## 🏅 BADGES

### Propósito

Gamificación funcional (hábitos, no ego).

### Campos

- `id` (PK)
- `user_id` (FK → USERS)
- `badge_type`
    - regular_player
    - always_present
    - recurring_organizer
- `created_at`

### Reglas

- Automáticos
- No configurables
- No comparativos

---

# 🧱 Modelo completo — Vista rápida

```
USERS
USER_STATS
EVENTS
MATCHES
MATCH_PARTICIPANTS
PLAYER_RATINGS
GOALS
BADGES

```

---

# 🧭 Principios y Reglas de Oro — Etapa 1

### Golden rules

> Los hechos se guardan.
Las conclusiones se derivan.
> 

> Los usuarios son identidad.
Los roles son comportamiento.
> 

> El partido es realidad.
El evento es intención.
> 

---

### Por qué este modelo es correcto para Etapa 1

- Minimiza fricción
- Evita sobreingeniería
- Escala globalmente
- Mantiene UX simple
- Produce datos útiles para IA futura

---

### Lo que explícitamente NO hacemos todavía

- Chat / mensajería
- Feed social
- Likes / seguidores
- Rankings públicos
- Pagos
- Wearables
- IA aplicada
- Scouting activo

Decir **NO ahora** es parte del diseño.

---

## 🧭 Regla práctica para decidir

Preguntate:

> “¿Esto se va a mostrar muchas veces por día?”
> 

Si **sí** → materializar

Si **no** → calcular

---

## ✅ Regla de oro (la que usan sistemas grandes)

> Los datos “fuente de verdad” se calculan.
Los datos “de lectura frecuente” se materializan.
> 

Instagram, Spotify, Sofascore, todos hacen esto.

### Nota final

Este modelo no busca verse grande.

Busca **soportar lo grande cuando llegue**.