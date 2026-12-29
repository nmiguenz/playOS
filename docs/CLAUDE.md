# CLAUDE.md — Índice de contexto para Claude

Este archivo es el punto de entrada para cualquier sesión de trabajo con Claude en PlayOS.

**Regla principal**: no cargues toda la documentación. Leé este archivo primero y luego cargá solo lo que necesitás según la tarea.

---

## Filosofía: Token-Efficient Context Loading

Este sistema de documentación está diseñado para funcionar con **carga de contexto eficiente en tokens**. La idea es simple: Claude no necesita (ni debe) leer todo el proyecto para cada tarea.

**Cómo funciona**:

1. `CLAUDE.md` es el único archivo que se carga siempre. Es el índice y el sistema de navegación.
2. Desde acá, Claude identifica qué archivos necesita según el tipo de tarea (ver "Guía por tipo de tarea" más abajo).
3. Solo se cargan los archivos relevantes — nunca la documentación completa ni todo el codebase.

**Por qué importa**:

- PlayOS tiene ~10.000 líneas de código y ~2.500 líneas de documentación. Cargar todo en cada tarea desperdicia contexto y degrada la calidad de las respuestas.
- Con carga selectiva, Claude trabaja con contexto denso y relevante en vez de ruido.
- La documentación está particionada por función: saber _qué existe_ (mvp), _cómo está construido_ (architecture), _qué datos hay_ (data-model), _cómo fluyen las cosas_ (workflows), _qué no se debe cambiar_ (decisions). Cada archivo se sostiene por sí solo.

**Regla para Claude**: si estás por leer un archivo y no podés justificar por qué lo necesitás para la tarea actual, no lo cargues.

---

## Norte de producto actual

PlayOS está en Capa 1 (Organización) y la prioridad es validarla más allá del grupo fundador. Las dos métricas que importan son:

1. **Grupos activos**: eventos distintos con partido en los últimos 30 días. Hoy: 1. Objetivo: 5.
2. **Retención semanal**: % de miembros de un evento que confirman asistencia cada semana. Objetivo: >75%.

Toda feature nueva debe pasar este filtro:

- ¿Ayuda a que un grupo nuevo adopte PlayOS? → prioridad alta.
- ¿Hace visible algo que hoy es invisible? → prioridad alta.
- ¿Agrega profundidad para usuarios existentes? → prioridad media.
- ¿Requiere masa crítica que no tenemos? → esperar.

Ver `docs/growth-plan.md` para el plan completo y la priorización.

---

## Estructura de documentación

| Archivo                | Qué contiene                              | Cuándo leerlo                                                                           |
| ---------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------- |
| `docs/mvp.md`          | Funcionalidades implementadas             | Cuando necesitás saber si algo existe o no                                              |
| `docs/architecture.md` | Stack, estructura del proyecto, patrones  | Cuando vas a tocar estructura, agregar archivos, o entender cómo se conectan las piezas |
| `docs/data-model.md`   | Tablas, campos, tipos, relaciones         | Cuando vas a hacer queries, modificar schema, o tocar datos                             |
| `docs/workflows.md`    | Flujos paso a paso con tablas y funciones | Cuando vas a modificar un flujo existente o entender side-effects                       |
| `docs/decisions.md`    | Decisiones de diseño tomadas              | Antes de proponer cambios de arquitectura — verificá que no esté ya decidido            |
| `docs/domain-model.md` | Modelo conceptual del dominio             | Solo si necesitás entender la visión a largo plazo (no es el estado actual)             |
| `docs/principles.md`   | Principios de producto                    | Solo para decisiones de producto de alto nivel                                          |
| `docs/product.md`      | Descripción del producto y usuarios       | Solo si necesitás contexto del "por qué" del producto                                   |
| `docs/glossary.md`     | Definiciones de términos                  | Si un término es ambiguo                                                                |
| `docs/growth-plan.md`  | Plan de crecimiento, fases, prioridades   | Antes de proponer features nuevas — verificá que esté alineado                          |

---

## Guía por tipo de tarea

### "Quiero agregar una feature nueva"

1. Leé `docs/growth-plan.md` para verificar que esté alineada con la priorización actual.
2. Leé `docs/mvp.md` para confirmar que no existe ya.
3. Leé `docs/decisions.md` para verificar si hay una decisión relevante.
4. Leé `docs/architecture.md` para entender dónde va el código.
5. Si toca datos, leé `docs/data-model.md`.

### "Quiero modificar un flujo existente"

1. Leé `docs/workflows.md` para el flujo específico.
2. Leé `docs/data-model.md` si toca tablas.
3. Leé `docs/decisions.md` si el cambio afecta una decisión tomada.

### "Quiero corregir un bug"

1. Leé `docs/architecture.md` para ubicar el archivo.
2. Si es de datos, leé `docs/data-model.md`.
3. Si es de flujo, leé `docs/workflows.md`.

### "Quiero refactorizar"

1. Leé `docs/architecture.md` completo.
2. Leé `docs/decisions.md` para no revertir decisiones intencionales.

### "Quiero entender el producto"

1. Leé `docs/product.md` y `docs/principles.md`.
2. Después `docs/mvp.md` para ver qué hay implementado.

### "Quiero trabajar en crecimiento o adquisición"

1. Leé `docs/growth-plan.md` para la priorización actual.
2. Leé `docs/mvp.md` para ver qué existe.
3. Leé `docs/product.md` si necesitás contexto del usuario.

---

## Mapa rápido de código

### Archivos más críticos (por complejidad y tráfico de cambios)

```
src/pages/match/MatchDetailPage.tsx    — ~1070 líneas, contenedor + lógica (secciones en components/match/detail/)
src/pages/match/CreateMatchPage.tsx    — creación con auto-invitación
src/pages/match/FinalizeMatchPage.tsx  — cierre, ratings, próximo partido
src/pages/match/LiveMatchPage.tsx      — partido en vivo con realtime
src/pages/event/EventDetailPage.tsx    — 3 tabs + admin panel
src/pages/veedor/VeedorPage.tsx        — operación pública por token
```

### Lógica de negocio (utils)

```
src/utils/formations.ts    — generación de formaciones, autoAssign por posición
src/utils/teamBalance.ts   — equipos equilibrados (determinista, ver D-020)
src/utils/attendanceActions.ts — confirmar asistencia (compartido, ver D-023)
src/utils/points.ts        — cálculo de puntos (DUPLICADO con SQL)
src/utils/matchStats.ts    — MVP, ratings, goleadores
src/utils/eventInsights.ts — stats agregadas del evento para "La previa"
src/utils/attendance.ts    — asistencia ajustada Bayesiana
src/utils/attendanceRank.ts — esa misma asistencia contada como puesto ("3 de 26")
src/utils/shareCard.ts     — la card compartible: SVG → canvas → PNG (ver D-042)
src/utils/overlap.ts       — detección de solapamiento temporal
src/utils/participants.ts  — helpers de nombres, fotos, iniciales
src/utils/formatters.ts    — formato de fechas/tiempos en español
src/utils/validation.ts    — schemas Zod de todos los formularios
```

### Tipos

```
src/types/database.types.ts  — schema de Supabase (MANUAL, no generado)
src/types/app.types.ts       — interfaces con joins para el frontend
```

### Estado global

```
src/store/authStore.ts   — sesión + perfil (Zustand)
src/store/themeStore.ts  — preferencia de tema claro/oscuro/sistema
src/store/matchStore.ts  — partido activo (Zustand, poco usado)
```

### Sistema de diseño

```
src/index.css                    — TOKENS: colores por tema, tipografías, escala
src/components/ui/Button.tsx     — primary | secondary | ghost | danger
src/components/ui/Card.tsx       — Card, SectionLabel, EmptyState, Skeleton
src/components/ui/Sheet.tsx      — hoja inferior en mobile, diálogo en desktop
src/components/ui/Drawer.tsx     — cajón lateral desde la derecha, todo el alto (en portal, ver D-032)
src/components/ui/SlotMeter.tsx  — el marcador de cupos (ver D-022)
src/components/ui/Accordion.tsx  — toggles del FAQ
src/components/ui/z.ts           — escala única de z-index
src/components/ui/rating.ts      — escala de valoración: clase + variable CSS (D-027)
src/components/ui/form.ts        — inputClass, labelClass, errorClass (D-028)
```

Los `.tsx` que exportan un componente **no exportan además constantes**: van en un `.ts` aparte (lo exige `react-refresh/only-export-components`).

---

## Convenciones del codebase

- **Lenguaje UI**: español argentino, sin i18n.
- **Comentarios en código**: mezcla de español e inglés.
- **Estilo**: Tailwind inline, dark theme (gray-950), mobile-first.
- **Queries**: directas a Supabase desde componentes, sin capa de servicios.
- **Formularios**: react-hook-form + Zod.
- **Tipos de DB**: casteos manuales (`as unknown as Type[]`) para joins.
- **State**: `useState` local en cada página, Zustand solo para auth.
- **Componentes**: funcionales con hooks, sin class components.
- **Rutas**: planas en `App.tsx`, sin lazy loading explícito.

---

## Workflow de trabajo

### 1. Plan First

Para cualquier tarea no trivial (3+ archivos, cambios de schema, flujos con side-effects):

- Proponé un plan antes de escribir código. Listá los archivos a tocar y los cambios en cada uno.
- Esperá confirmación antes de ejecutar.
- Si algo sale mal o el approach no funciona, **STOP**: re-planificá antes de seguir parchando.

Para fixes simples y obvios (typo, ajuste de estilo, un campo nuevo en un form): ejecutá directo.

### 2. Verificación antes de dar por terminado

- Nunca marcar una tarea como completa sin verificar que funciona.
- Si el cambio toca un flujo documentado en `docs/workflows.md`, repasá los side-effects.
- Preguntate: "¿un senior haría merge de esto sin comentarios?". Si no, seguí iterando.
- Si tocaste `utils/points.ts`, verificá que el SQL sigue consistente (decisión D-004).
- Si tocaste `database.types.ts`, verificá que los tipos matchean con Supabase.

### 3. Elegancia balanceada

- Para cambios simples y obvios: hacelo simple, no sobre-diseñes.
- Para cambios no triviales: pausá y preguntate "¿hay una forma más limpia?".
- Si un fix se siente hacky, buscá la solución elegante. Pero no refactorées medio proyecto para arreglar un bug.
- MatchDetailPage ya tiene ~1070 líneas — cualquier cambio ahí debe ser quirúrgico.

### 4. Aprendizaje continuo

- Cuando el usuario corrija un error o un approach, registrá la lección en `docs/decisions.md` como nueva decisión (D-XXX) para no repetirla.
- Revisá `docs/decisions.md` al inicio de cada sesión que toque arquitectura o flujos.

---

## Principios de código

- **Simplicidad primero**: cada cambio debe ser lo más simple posible. Impactar el mínimo de código.
- **Impacto mínimo**: los cambios solo deben tocar lo necesario. No "mejorar de paso" cosas que no se pidieron.
- **Sin laziness**: buscar la causa raíz. Sin fixes temporales. Sin "esto después lo arreglamos". Estándares de senior developer.
- **Consistencia con lo existente**: si el codebase usa un patrón (ej: queries inline, useState local, Tailwind inline), seguí ese patrón. No introduzcas patrones nuevos sin que se pida.

---

## Reglas del proyecto

1. **No proponer capa de servicios, API REST, ni middleware** sin que se lo pidan. La decisión D-001 es intencional.
2. **No proponer i18n** salvo que se pida. La decisión D-011 es intencional.
3. **Si tocás puntos, actualizá AMBOS**: `utils/points.ts` y el SQL. Decisión D-004.
4. **database.types.ts es manual**: si agregás una tabla o columna, hay que actualizar este archivo.
5. **Los guests no votan ni acumulan puntos**. Decisión D-009.
6. **Formaciones se generan, no se curan**. Decisión D-005.
7. **MatchDetailPage ahora son ~1070 líneas** y sus secciones viven en `components/match/detail/`. Es un contenedor: la lógica se queda ahí, las secciones son presentación. Decisión D-024.
8. **Realtime acotado**: goles en live/veedor (D-018), más participantes, ratings, miembros del evento y `notifications` (D-032). No se agrega a nada más sin motivo.
9. **El veedor opera por RPCs** con token, no por sesión. Decisión D-010.
10. **Overlap se valida en 3 lugares**: crear partido, confirmar asistencia, invite link. Decisión D-013.
11. **El armado de equipos equilibrados es determinista** y su previa no se persiste hasta que un admin la confirma. Decisión D-020.
12. **Colores solo por token** (`bg-surface`, `text-fg`, `bg-accent`…), nunca `bg-gray-900` ni `text-white` sueltos. Excepciones y reglas del tema en D-021.
13. **Confirmar asistencia se hace con `utils/attendanceActions`**, no reimplementando las reglas. Decisión D-023.
14. **Iconos de lucide, nunca emoji** para datos. Decisión D-025.
15. **El evento abre en portada**, no en pestañas. Decisión D-026.
16. **Una sola barra en toda la app**: `AppBar`. `PageHeader` y `AppHeader` son envoltorios. Decisión D-029.
17. **Los valores de los puntos NO son configurables** por evento: rompería `users.global_points`. Decisión D-030.
18. **Nada de `watch()` de react-hook-form**: rompe la memoización del compilador. Decisión D-031.
19. **Alerta ≠ aviso**: lo que te espera se DERIVA (`usePendingActions`), lo que pasó se GUARDA (`notifications`). Nunca guardar un pendiente como fila. Decisión D-032.
20. **Fecha suelta con `isoDate()`**, nunca `toISOString().slice(0, 10)` — esa es la fecha UTC y en Argentina se adelanta un día a partir de las 21:00. Para instantes sí va `toISOString()`. Decisión D-033.
21. **El reloj en vivo (`useElapsed`) va en el componente más chico que lo muestre**, nunca en una pantalla: cambia estado una vez por segundo. Decisión D-034.
22. **La pechera es una marca, nunca texto de color**, y adentro de la placa nada usa `text-fg`: va `text-on-slab`. Los equipos se nombran SOLO con `teamName()`. Decisión D-035.
23. **Una barra promete un techo**: solo van en barra los datos con máximo real (sobre 5, sobre 100%). Los conteos van en tarjeta. Decisión D-035.
24. **El texto de un aviso se escribe SOLO en `notificationCopy.ts`**: lo usan la campana y el service worker. El servidor manda `kind` + ids, nunca prosa. Decisión D-036.
25. **`src/sw.ts` es nuestro**: si se toca, hay que probar la app en modo avión — ahí vive el precache. Decisión D-036.
26. **Un aviso se OCULTA (`dismissed_at`), nunca se borra**: la fila es la que tiene tomado el índice de "una sola vez" y evita que el aviso vuelva a la hora. Decisión D-037.
27. **Un pendiente solo se descarta si está VENCIDO**, y el descarte va a `localStorage`, no a la base: guardarlo como fila sería romper D-032. Decisión D-037.
28. **Cuántas líneas tiene una formación lo decide `linesFor()`**, y menos de 6 por equipo son dos. Dónde se para cada uno lo decide `placeByDepth()` — posición declarada, y a igualdad manda goles + puntuación. Decisión D-037.
29. **Cada feature nueva necesita un "momento compartible"**: si no genera algo que el usuario pueda mostrar o compartir, preguntar si realmente vale la pena. Decisión D-038.
30. **La Home es un hub, no una lista**: priorizar contexto y actividad sobre navegación plana. Decisión D-039.
31. **Nadie queda afuera sin contexto**: si el sistema excluye a alguien (waitlist, rechazo, no seleccionado), SIEMPRE mostrar qué pasó, por qué, y qué puede hacer. Nunca en silencio. Decisión D-040.
32. **El reemplazo es invitación, no chat**: buscar reemplazo usa invitaciones dirigidas con contexto completo (zona + posición). La comunicación posterior va por WhatsApp (deeplink). No construir mensajería interna. Decisión D-041.
33. **La card compartible no lleva librería**: se dibuja como SVG y se rasteriza en canvas. La foto va en el canvas ANTES del SVG y las fuentes van embebidas adentro del SVG — un SVG rasterizado no tiene acceso a red ni al CSS de la página. Decisión D-042.
34. **Nada que salga de la app lleva a un jugador con `data_removed`**: se filtra al armar los datos, no en la vista. Decisión D-042.
35. **Nunca `users(*)`**: se pide con `USER_COLUMNS` o `WITH_USER`. Una columna nueva de `users` nace privada; para mostrarla va en esa lista **y** en un GRANT. Decisión D-043.
