# PlayOS — Plan de crecimiento

## Diagnóstico

PlayOS tiene un motor sofisticado (asistencia bayesiana, team balance, live match, puntos, ratings) con 70+ usuarios registrados pero actividad concentrada en un solo grupo. El problema no es la lógica — es que esa lógica es invisible para el usuario y no existe ningún mecanismo de adquisición ni de retención entre partidos.

**Dos problemas centrales:**
1. La gente no llega al producto (no hay gancho de adquisición).
2. La que llega siente que "es todo muy de back" (el valor no se ve ni se siente).

**Lo que NO es el problema:** falta de features avanzadas (torneos, pagos, marketplace). Agregar features sobre un producto invisible lo hace más complejo, no más atractivo.

---

## Principio rector

> Antes de agregar algo nuevo, hacer visible lo que ya existe.
> Antes de buscar usuarios nuevos, darle a los actuales algo que quieran mostrar.

---

## Fase 0 — Hacer visible lo invisible (2-3 semanas)

**Objetivo:** que el usuario sienta y vea el valor que PlayOS ya le da. Que tenga algo para mostrar.

### 0.1 — Card post-partido compartible

Cuando un partido termina, generar una card visual (formato Instagram Story 1080×1920) con:
- Resultado y fecha
- MVP(s) del partido
- Goles y goleadores
- Foto del partido (si se subió)
- Logo de PlayOS + QR o link del evento
- Botón "Compartir" que usa Web Share API → WhatsApp, Instagram Stories, Twitter

**Por qué importa:** cada card compartida es publicidad orgánica gratuita. El jugador presume, el que ve pregunta "¿qué es PlayOS?".

**Archivos a tocar:** nuevo componente `ShareCard.tsx` en `components/match/`, integrar en `MatchDetailPage` para partidos `finished`. Usar `html-to-canvas` o SVG inline para generar la imagen.

### 0.2 — Hacer explícito el "por qué" del sistema

Donde hoy hay un check de confirmación mudo, mostrar contexto:

- **Al confirmar asistencia:** "Entraste · Tu asistencia: 87% (puesto 3 de 26)"
- **Al quedar en waitlist:** "Estás en espera · Tu asistencia: 45% · Entran los que vinieron más"
- **En la lista de jugadores:** mostrar la posición en el ranking de asistencia, no solo el porcentaje
- **Al armar equipos:** "Equipos armados por posición y rendimiento · Balance: 92%"
- **Al votar:** "Tu voto cuenta · Faltan 4 votos para revelar la figura"

**Archivos a tocar:** `MatchDetailPage.tsx`, `components/match/detail/`, `attendanceActions.ts` (agregar contexto al return).

### 0.3 — Resumen post-partido enriquecido

Hoy el partido termina y la info queda dispersa en la página. Crear una sección "Resumen" cohesiva que aparezca en `MatchDetailPage` para partidos `finished`:

- Marcador grande con nombres de equipo y pecheras
- Timeline de goles con minuto
- MVP destacado con rating y foto
- Top 3 valoraciones
- Breakdown de puntos del partido
- Botón de compartir card (0.1)

**Archivos a tocar:** nuevo componente `MatchSummary.tsx`, refactorizar la sección post-partido de `MatchDetailPage`.

### 0.4 — Perfil como "credencial deportiva"

El perfil existe pero no comunica identidad. Rediseñar para que se sienta como una tarjeta de presentación deportiva:

- Hero section con foto, nombre, posición, ciudad
- Stat line destacada: PJ | Goles | Rating | Asistencia
- Gráfico de actividad tipo GitHub contributions (calendario de partidos jugados)
- Racha actual ("Viniste a los últimos 8 partidos")
- Perfil compartible (link público `/profile/:username`)
- Botón "Compartir mi perfil" (Web Share API)

**Archivos a tocar:** `ProfilePage.tsx` (refactorizar los 781 líneas), nuevos componentes en `components/profile/`.

---

## Fase 1 — Mecanismos de crecimiento (3-4 semanas)

**Objetivo:** que nuevos grupos puedan adoptar PlayOS sin que Nico esté ahí explicando.

### 1.1 — Buscar reemplazo (dos canales)

Dolor real: el organizador tiene un hueco para el martes y necesita llenarlo con
alguien que NO está en su evento. Hoy su única opción es salir de PlayOS y
resolver por WhatsApp. Eso es una falla del producto.

La solución son dos canales complementarios: uno dirigido (dentro de PlayOS) y
uno abierto (fuera de PlayOS). Los dos se activan desde el mismo botón
"Buscar reemplazo" en el detalle del partido cuando hay cupos libres.

#### Canal A — Convocatoria dirigida (dentro de PlayOS)

El organizador toca "Buscar reemplazo" y PlayOS le muestra jugadores
registrados que NO son miembros de su evento, filtrados por:
- **Zona**: ciudad o cercanía geográfica (usa `city` del perfil, no GPS)
- **Posición**: si falta un arquero, muestra arqueros primero
- **Reputación**: ordenados por asistencia global y rating

El organizador toca un jugador y le envía una invitación con contexto
completo: fecha, hora, cancha, formato, cuántos faltan. El jugador recibe
una push notification, abre la app, ve los detalles y acepta o rechaza.

No hay chat. La invitación ya dice todo. Si necesitan coordinar después,
el perfil del otro muestra un botón de WhatsApp (deeplink `wa.me/{tel}`
con mensaje pre-armado).

**Por qué funciona sin masa crítica:** no es descubrimiento pasivo (abrir y
scrollear). Es búsqueda activa en momento de necesidad. Con 70 usuarios
en Buenos Aires, si 5 son arqueros, el organizador que necesita uno los
encuentra. Es útil desde el día uno.

**Qué pasa con el jugador invitado:**
- Recibe push: "Te invitan a jugar el martes 21:00 en Cancha Norte (fútbol 7)"
- Acepta → queda como participante del partido (no del evento)
- Al jugar, acumula historial, rating, puntos globales → construye identidad
- Si le gusta el grupo, el organizador puede invitarlo al evento
- Si queda afuera o es rechazado, recibe contexto claro de por qué

**Experiencia del que queda afuera:** este es un punto crítico. Si PlayOS
saca a alguien de un partido o no lo acepta, nunca en silencio. Siempre:
1. Qué pasó: "No entraste a este partido"
2. Por qué: "Hay 14 confirmados para 12 cupos, tu asistencia está en puesto 16"
3. Qué hacer: "Vení a los próximos partidos para subir tu prioridad"

**Archivos nuevos:** componente `FindReplacementSheet.tsx`, nuevo query de
búsqueda de usuarios por zona + posición, RPC `invite_external_player`,
extensión de `match_participants` para invitaciones fuera de evento.
Campo opcional `phone` en `users` con toggle de visibilidad.

#### Canal B — Link público (fuera de PlayOS)

Desde el mismo "Buscar reemplazo", opción "Compartir link público".
Genera un link que el organizador tira en WhatsApp, Twitter, Instagram:
- Muestra: fecha, hora, ubicación, cuántos faltan, nivel del grupo
- El que entra puede anotarse (crea cuenta si no tiene)
- El organizador aprueba o rechaza desde la app

Cada link es publicidad orgánica gratuita. Es el canal de adquisición
principal de nuevos usuarios.

**Archivos nuevos:** `pages/open/OpenSlotPage.tsx` (landing pública),
RPC `create_open_slot`, `join_open_slot`.

### 1.2 — Landing page pública

Hoy `play-os-flax.vercel.app` muestra el template de Vite. Necesita una landing que comunique:
- Qué es PlayOS en una línea: "Organizá tu fútbol. Que jueguen los que se lo merecen."
- Cómo funciona en 3 pasos: Creá un evento → Invitá a tu grupo → El sistema se encarga
- Video o capturas de la app en uso
- CTA: "Empezá gratis" → registro

**Archivos nuevos:** `pages/landing/LandingPage.tsx`, ruta pública en `App.tsx`.

### 1.3 — Onboarding del organizador nuevo

Hoy un organizador nuevo tiene que: registrarse → crear evento → invitar uno por uno por username. Eso es demasiada fricción.

Mejorar:
- Post-registro, mostrar un wizard: "¿Qué querés hacer?" → "Armar un grupo para jugar"
- Crear evento en 2 pasos (nombre + día)
- Invitar por link de WhatsApp (no por username)
- Link de invitación al evento que funcione sin cuenta (crea cuenta al aceptar)
- Template de mensaje de WhatsApp: "Che, armé el grupo de fútbol en PlayOS. Entren acá: [link]"

**Archivos a tocar:** `CreateEventPage.tsx`, nuevo componente `OnboardingWizard.tsx`, mejorar el flujo de `invite_token` del evento.

### 1.4 — Notificaciones push

Sin notificaciones, la app solo existe cuando el usuario la abre. Esto es letal para la retención.

Prioridad:
1. "Te invitaron a un partido" (el más crítico)
2. "Entraste al partido / Quedaste en espera" (cambios de estado)
3. "Mañana jugás a las 21:00" (recordatorio)
4. "El partido terminó, votá a tus compañeros" (engagement post-partido)
5. "Tu grupo necesita jugadores para el martes" (reenganche)

**Archivos a tocar:** `sw.ts` (ya existe base), Supabase Edge Functions para envío, tabla `push_subscriptions`, `notificationCopy.ts` (ya existe).

---

## Fase 2 — UX y estética (en paralelo con Fase 0 y 1)

**Objetivo:** que PlayOS se sienta como un producto terminado, no como un proyecto en desarrollo.

### 2.1 — Sistema de diseño: lo que falta

El sistema de tokens (colores, tipografía, border radius) está bien armado. Lo que falta:

- **Transiciones y animaciones:** confirmar asistencia debería tener un feedback visual satisfactorio (checkmark animado, confetti sutil). Hoy todo es instantáneo y mudo.
- **Microinteracciones:** pull-to-refresh, skeleton loaders consistentes, haptic feedback en acciones clave.
- **Jerarquía visual en listas:** la lista de jugadores es un bloque monótono. Destacar al jugador con la pill de su posición, su stat más relevante, su avatar.
- **Empty states con personalidad:** "Todavía no hay partidos" debería motivar, no informar.

### 2.2 — Home page: el hub, no una lista

La Home hoy es una lista de partidos próximos + FAQs. Debería ser el hub deportivo del jugador:

- **Hero:** tu próximo partido con countdown ("Jugás en 2 días, 4 horas")
- **Tus números de la semana/mes:** goles, rating, racha
- **Feed de actividad del evento:** "Juan confirmó", "Se armaron los equipos", "Nuevo partido creado"
- **Eliminar el FAQ** de "Cómo funciona" de la Home. Ese contenido va en onboarding o en una sección de ayuda.

### 2.3 — Navegación

3 tabs (Inicio, Partido, Perfil) es escaso para la cantidad de features que tiene la app. Considerar:

- **Inicio** — hub con próximos partidos y actividad
- **Evento** — el evento favorito con todas sus tabs
- **+** (crear) — nuevo partido o nuevo evento
- **Calendario** — ya existe CalendarPage, darle protagonismo
- **Perfil** — identidad deportiva

### 2.4 — Tema claro como default

El tema oscuro es muy bueno, pero el claro debería ser el default para nuevos usuarios. Razón: en capturas y shares, el tema claro se lee mejor y se siente más "app terminada" para un ojo nuevo.

### 2.5 — Tipografía y espaciado

Archivo Variable es buena elección. Revisar:
- Los `text-2xs` (11px) son demasiado pequeños en mobile para info importante (status del partido, asistencia).
- El espaciado vertical entre secciones en MatchDetailPage es inconsistente.
- Los labels `text-fg-muted` a veces son tan tenues que parecen deshabilitados.

---

## Fase 3 — Features de expansión (una vez validado el crecimiento)

**Solo después de que PlayOS tenga al menos 3 grupos activos que no sean el de Nico.**

### 3.1 — Registro de pago (no cobro)

No integrar Mercado Pago todavía. Solo tracking: el organizador marca "Pagó" / "No pagó" por jugador. Opcional. Sin bloquear nada.

**Por qué no cobro real:** es complejidad legal, soporte, edge cases, y no es el dolor que impide el crecimiento hoy.

### 3.2 — Torneos simplificados

Mínimo viable: un torneo es una secuencia de partidos con una tabla de posiciones compartida. No hace falta fixtures, llaves, ni playoffs en la V1. Solo: "Este mes jugamos todos contra todos y acá van los puntos."

### 3.3 — Descubrimiento por zona

Cuando haya masa crítica (50+ eventos activos), mostrar eventos públicos cercanos. No antes — un mapa vacío es peor que no tener mapa.

---

## Cambios al CLAUDE.md

### Agregar sección: Norte de producto actual

```markdown
## Norte de producto actual

PlayOS está en Capa 1 (Organización) y la prioridad es validarla más allá
del grupo fundador. Las dos métricas que importan son:

1. **Grupos activos**: ¿cuántos eventos distintos tuvieron partido en los
   últimos 30 días? Hoy: 1. Objetivo: 5.
2. **Retención semanal**: ¿qué % de los miembros de un evento confirman
   asistencia cada semana? Hoy: ~60%. Objetivo: >75%.

Toda feature nueva debe pasar este filtro:
- ¿Ayuda a que un grupo nuevo adopte PlayOS? → prioridad alta.
- ¿Hace visible algo que hoy es invisible? → prioridad alta.
- ¿Agrega profundidad para usuarios existentes? → prioridad media.
- ¿Requiere masa crítica que no tenemos? → esperar.
```

### Agregar al mapa de código

```markdown
### Nuevos archivos (Fase 0-1)
src/components/match/ShareCard.tsx        — card compartible post-partido
src/components/match/MatchSummary.tsx     — resumen cohesivo de partido terminado
src/components/match/FindReplacementSheet.tsx — buscar reemplazo: filtro por zona/posición
src/components/onboarding/               — wizard para organizador nuevo
src/pages/open/OpenSlotPage.tsx           — landing pública Canal B ("nos falta uno")
src/pages/landing/LandingPage.tsx         — landing de producto
```

### Modificar reglas del proyecto

Agregar:
```markdown
29. **Cada feature nueva necesita un "momento compartible"**: si no genera
    algo que el usuario pueda mostrar o compartir, preguntar si realmente
    vale la pena. Decisión D-038.
30. **La Home es un hub, no una lista**: priorizar contexto y actividad
    sobre navegación plana. Decisión D-039.
31. **Nadie queda afuera sin contexto**: si el sistema excluye a alguien
    (waitlist, rechazo, no seleccionado), SIEMPRE mostrar qué pasó,
    por qué, y qué puede hacer. Nunca en silencio. Decisión D-040.
32. **El reemplazo es invitación, no chat**: buscar reemplazo usa
    invitaciones dirigidas con contexto completo. La comunicación
    posterior va por WhatsApp (deeplink). No construir mensajería
    interna. Decisión D-041.
```

---

## Priorización: qué hacer primero

| Orden | Tarea | Impacto | Esfuerzo | Por qué primero |
|---|---|---|---|---|
| 1 | Card compartible (0.1) | 🔥🔥🔥 | Bajo | Canal de adquisición orgánico inmediato |
| 2 | Hacer visible el "por qué" (0.2) | 🔥🔥🔥 | Bajo | Transforma la percepción sin agregar features |
| 3 | Notificaciones push (1.4) | 🔥🔥🔥 | Medio | Sin esto la app muere entre partidos, y el Canal A de 1.1 no funciona |
| 4 | Buscar reemplazo — Canal A dirigido (1.1A) | 🔥🔥🔥 | Medio | Dolor real de organizadores + con 70 usuarios ya es útil |
| 5 | Buscar reemplazo — Canal B link público (1.1B) | 🔥🔥🔥 | Bajo | Cada link es una puerta de entrada para usuarios nuevos |
| 6 | Experiencia del rechazado (1.1 transversal) | 🔥🔥🔥 | Bajo | Sin esto, el sistema de prioridad se siente injusto |
| 7 | Landing page (1.2) | 🔥🔥 | Bajo | Hoy no hay forma de entender PlayOS desde afuera |
| 8 | Resumen post-partido (0.3) | 🔥🔥 | Bajo | Hace que el partido "quede" en vez de desaparecer |
| 9 | Onboarding mejorado (1.3) | 🔥🔥 | Medio | Reduce fricción de adopción |
| 10 | Perfil como credencial (0.4) | 🔥🔥 | Medio | Construye la identidad deportiva que la visión promete |
| 11 | Home como hub (2.2) | 🔥 | Medio | Mejora retención pero no adquisición |
| 12 | Registro de pago (3.1) | 🔥 | Bajo | Dolor real pero no urgente |

Nota: push notifications (3) sube antes de buscar reemplazo (4) porque
el Canal A depende de push para funcionar. Sin notificaciones, la
invitación dirigida llega muda y nadie la ve.

---

## Trade-offs de este plan

**Lo que sacrificás:**
- Torneos se postergan. Los usuarios que lo piden van a tener que esperar.
- No hay chat nativo. La comunicación directa pasa por WhatsApp.
- No hay descubrimiento pasivo por zona (browsing tipo Tinder). Solo búsqueda activa del organizador.
- No hay integración con Mercado Pago (complejidad legal/técnica).
- No hay multi-deporte (mantener foco en fútbol).

**Lo que ganás:**
- Un producto que se entiende desde afuera sin explicación.
- Dos canales de crecimiento: cards compartibles + links públicos de reemplazo.
- El organizador resuelve "me falta uno" sin salir de PlayOS.
- Los jugadores que entran por reemplazo construyen identidad deportiva desde el primer partido.
- Nadie queda afuera sin saber por qué.
- Base sólida para todo lo que viene después.

---

## Métrica de éxito a 90 días

- 5+ eventos activos (grupos distintos jugando semanalmente)
- 150+ usuarios registrados (hoy: 70+)
- Al menos 10 cards compartidas en redes sociales
- Al menos 15 jugadores que entraron por reemplazo (Canal A o B)
- Push notifications funcionando con >60% de opt-in
- 0 quejas de "me sacaron sin explicación"
