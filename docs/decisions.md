# Decisions — Decisiones tomadas

Este registro documenta decisiones de diseño y arquitectura que ya están implementadas. Claude no debería cuestionarlas ni proponer alternativas salvo que se le pida explícitamente.

---

## D-001: Sin backend propio

**Decisión**: toda la lógica server-side vive en Supabase (RPCs, Row Level Security, triggers). No hay API propia, Edge Functions, ni middleware.

**Contexto**: el proyecto es MVP con un solo desarrollador. Supabase provee auth, DB, storage, y realtime en un solo servicio.

**Implicación**: las queries se hacen directamente desde componentes React. La lógica de negocio se reparte entre utils de TypeScript (client-side) y funciones SQL (server-side).

---

## D-002: Schema tipado manualmente

**Decisión**: `database.types.ts` se mantiene a mano en lugar de generarlo con `supabase gen types`.

**Implicación**: al cambiar el schema de Supabase, hay que actualizar el archivo manualmente. El archivo incluye un comentario recordando esto.

---

## D-003: Zustand mínimo, estado local por página

**Decisión**: solo dos stores globales (`authStore`, `matchStore`). Todo lo demás es `useState` local en cada página que carga sus datos al montar.

**Contexto**: evita complejidad de cache invalidation y mantiene cada página auto-contenida.

**Implicación**: las páginas son verbose (muchos useState, useEffect con queries) pero predecibles. No hay datos stale entre navegaciones.

---

## D-004: Puntos duplicados en client y server

**Decisión**: la fórmula de puntos existe en `utils/points.ts` (para mostrar breakdown en UI) y en SQL `match_player_points()` (para recalcular al finalizar).

**Regla**: si se cambia una, hay que cambiar la otra. El código TypeScript tiene un comentario explícito sobre esto.

---

## D-005: Formaciones generadas dinámicamente

**Decisión**: no hay una lista curada de formaciones. Se generan todas las combinaciones válidas de 3 filas (DEF-MID-FWD, cada fila ≥ 1) para N jugadores de campo.

**Contexto**: soporta cualquier tamaño de equipo (fútbol 5, 7, 9, 11 o custom) sin mantener una tabla de formaciones.

---

## D-006: Asistencia ajustada Bayesiana

**Decisión**: la prioridad de invitación y el indicador de asistencia usan smoothing Bayesiano: `(played + 3*0.5) / (committed + 3)`.

**Contexto**: evita que un jugador con 1/1 (100%) le gane a uno con 9/10 (90%). Los nuevos sin historial arrancan en ~0.5.

**Dónde se usa**: auto-invitación al crear partido de evento, recomputación de invitaciones, indicador visual en lista de jugadores.

---

## D-007: Votación todo-o-nada

**Decisión**: un jugador debe valorar a todos los demás o a ninguno. No se permite voto parcial.

**Contexto**: evita sesgos por valorar solo a amigos/rivales. Simplifica el cálculo de MVP.

---

## D-008: Revelación de ratings con quórum >50%

**Decisión**: los promedios de rating y el MVP se muestran solo cuando más del 50% de los elegibles votaron.

**Contexto**: evita que un solo voto determine el MVP.

---

## D-009: Guests excluidos de ratings y puntos

**Decisión**: los invitados sin cuenta (`user_id = null`) pueden jugar, anotar goles, y aparecer en formaciones, pero no votan, no son votados, no acumulan puntos, y no tienen stats de asistencia.

**Contexto**: no tienen identidad persistente. Motivar el registro.

---

## D-010: Veedor opera por RPCs dedicadas

**Decisión**: el veedor (persona externa sin cuenta que controla el partido en vivo) usa RPCs dedicadas (`veedor_start_match`, `veedor_score_goal`, etc.) que se autentican por `viewer_token` en lugar de por sesión de usuario.

**Contexto**: permite que alguien en la cancha (ej: el árbitro, un amigo que no juega) opere el marcador sin necesitar cuenta.

---

## D-011: Todo en español, sin i18n

**Decisión**: toda la UI, validaciones, y mensajes están hardcodeados en español argentino.

**Contexto**: MVP dirigido a mercado argentino/LATAM.

---

## D-012: Dark theme, mobile-first

**Decisión**: tema oscuro (gray-950 base) con Tailwind. Diseño mobile-first. BottomNav fijo con 3 tabs.

---

## D-013: Overlap temporal bloquea confirmación

**Decisión**: un jugador no puede estar confirmado en dos partidos que se solapan temporalmente.

**Implementación**: `findConfirmedOverlap()` consulta `match_participants` con join a `matches` para encontrar conflictos. Se chequea al confirmar asistencia, al crear partido si va a jugar, y al unirse por invite link.

---

## D-014: Auto-invitación con empates extendidos

**Decisión**: cuando el corte de invitación cae en un empate de asistencia ajustada, todos los empatados quedan como `invited` (no `waitlist`), incluso si eso supera los slots disponibles. El primero en confirmar ocupa el lugar.

**Contexto**: justo para jugadores con la misma asistencia. El sistema de waitlist→invited se rebalancea cuando alguien confirma o cancela.

---

## D-015: Recalc completo de puntos al finalizar

**Decisión**: al finalizar un partido, `recalc_points_for_match` recalcula los puntos de todos los participantes desde cero (no incremental).

**Contexto**: asegura consistencia. Si se corrige un dato post-partido (ausente, score), el recalc corrige todo.

---

## D-016: Late cancel a las 12 horas

**Decisión**: si un jugador confirmado cancela con menos de 12 horas antes del partido, se marca `late_cancel: true` y recibe penalización de -2 puntos al finalizar.

---

## D-017: Evento favorito único

**Decisión**: cada usuario puede tener un solo `favorite_event_id`. Se muestra destacado en Home con acceso rápido al próximo partido.

---

## D-018: Realtime solo para goles

**Decisión**: Supabase Realtime se usa exclusivamente para sincronizar goles en `LiveMatchPage` y `VeedorPage`. No hay realtime para participantes, status del partido, chat, ni notificaciones.

---

## D-019: Co-MVPs por empate exacto

**Decisión**: si dos o más jugadores empatan en rating promedio (redondeado a 3 decimales), todos son co-MVPs. No hay desempate por votos ni por goles.

**Contexto**: justo para el arquero que no puede hacer goles pero puede tener buen rating.

---

## D-020: Equipos equilibrados deterministas, con previa compartida

**Decisión**: en eventos con **≥5 partidos finalizados** y ≥4 confirmados, los equipos se arman con el algoritmo de balance de `utils/teamBalance.ts` en vez del reparto aleatorio de `autoAssign`. Por debajo de ese umbral, y en partidos sin `event_id`, sigue mandando `autoAssign`.

**Reglas que no se deben romper**:

1. **El algoritmo es determinista**: nada de `Math.random`; los desempates salen de un hash de `match.id`. Es lo que permite que la previa se muestre a todos los confirmados **sin persistirla**. Si se le mete aleatoriedad, cada usuario vería equipos distintos (ese era el bug de `FormationBoard`, que corría `autoAssign` en el mount de cada viewer).
2. **La previa no se escribe en la base**. Se recalcula sola cuando cambia el plantel. Persistirla exigiría que un jugador común escriba filas ajenas, que es justo lo que cierra la RLS.
3. **Confirmar es un acto explícito de un admin** (organizador o admin del evento). Recién ahí se persisten `team`/`slot_index` y se setea `teams_confirmed_at`.
4. **Una vez confirmados, los equipos NO se re-equilibran solos** aunque cambie el plantel: se le avisa al admin y él decide. Auto-reacomodar pisaría una decisión humana.
5. **Pesos** (perfil "Equilibrado"): valoración 40%, puntos 25%, goles 15%, % victorias 10%, asistencia 10%. Viven en `DEFAULT_WEIGHTS`.
6. **Cascada de datos por jugador**: datos del evento (aunque sean pocos, con suavizado bayesiano) → stats globales → neutro del grupo. La valoración global se compara contra el grupo del evento porque comparte escala (1-5); los puntos globales se normalizan aparte porque son un acumulado de toda la app.

**Contexto**: `autoAssign` solo miraba posiciones, así que un evento con historial podía terminar con todas las figuras del mismo lado. La normalización usa z-score recortado sobre el grupo de confirmados: un dato faltante cae exactamente en la media, que es el "neutro" sin necesidad de un caso especial.

**Cuidado**: al normalizar, comparar el desvío con un umbral **relativo** (`sd < 1e-9 * (|media| + 1)`), no con `sd === 0`. Cuando todos tienen el mismo valor el desvío queda en ~1e-16 por redondeo, y dividir por eso convierte ruido de punto flotante en diferencias de nivel inventadas.

---

## D-021: Sistema de diseño con tokens y tema claro/oscuro

**Decisión**: todos los colores salen de tokens semánticos definidos en [index.css](src/index.css) (`canvas`, `surface`, `surface-2`, `fg`, `fg-muted`, `border`, `accent`, `attention`, `live`, `team-a`, `team-b`, `track`). **No se escriben colores de Tailwind directo** (`bg-gray-900`, `text-white`, `bg-emerald-500`) en pantallas nuevas.

**Reglas**:

1. El tema lo aplica un **script inline en `index.html` antes del primer paint**. Si se moviera a React habría un destello del tema equivocado en cada carga.
2. La preferencia (`claro` | `oscuro` | `sistema`) vive en `localStorage` bajo `playos.tema` y la maneja `store/themeStore.ts`. El control está **solo** en el menú ☰ del perfil: un tema, un lugar.
3. **Excepciones legítimas al token**: hay superficies que no dependen del tema y ahí el texto va en blanco literal — la cancha (`FormationBoard`, `LivePitch`, siempre verde oscura), el degradado sobre la foto del ganador, y los botones de color sólido (`bg-red-500`, `bg-blue-500`). `text-on-accent` es **solo** para texto sobre `bg-accent`.
4. Tipografías **autohospedadas** con `@fontsource` (Archivo para UI, IBM Plex Mono para datos). Nada de Google Fonts por CDN: el service worker las precachea y la app anda sin señal.
5. Los números que se leen como marcador (horas, resultados, cupos, tabla, calendario) llevan la clase `.tabular`.

**Contexto**: `index.css` tenía 16 líneas y cero tokens; el mismo shell de modal estaba copiado 5 veces con z-index y opacidades ya divergentes. El z-index ahora sale de `components/ui/z.ts`.

---

## D-022: El marcador de cupos

**Decisión**: la ocupación de un partido se muestra con `SlotMeter` — **una marca vertical por cada lugar real**, no una barra de progreso. Llena = va, contorno = en espera, hairline = libre.

**Contexto**: es el elemento visual que identifica a la app. Cada marca es una persona, no un porcentaje, porque en el fútbol amateur el problema concreto es si se llegan a juntar los cupos. Con más de 24 lugares cae a barra, que es cuando las marcas dejan de leerse.

---

## D-023: Confirmar asistencia vive en un solo lugar

**Decisión**: la lógica de "Voy" está en [utils/attendanceActions.ts](src/utils/attendanceActions.ts) y la usan **tanto** la Home como el detalle del partido. Son tres escrituras con reglas finas: cupo lleno → lista de espera, solapamiento bloqueante, y alta como miembro del evento **sin pisar el rol de un admin**.

**Contexto**: tener esto duplicado ya causó un bug real (un `upsert` degradaba a los admin del evento a member). Si aparece otra pantalla que confirme asistencia, usa este util.

**Vocabulario**: los botones dicen **Voy / No voy** y los estados usan la misma palabra (**Va / No va / En espera / Falta responder**). "Rechazó" sonaba a trámite y confundía.

---

## D-024: El detalle del partido se compone de secciones

**Decisión**: `MatchDetailPage` es un **contenedor**. Mantiene el estado y las queries, y reparte por props a los componentes de `src/components/match/detail/`: `MatchHero`, `MatchPrevia`, `MatchResult`, `MatchRoster`, `MatchAdminTools`. Pasó de **1.850 a ~1.070 líneas**.

**Reglas**:

1. **La lógica de negocio se queda en el contenedor** (confirmar asistencia, `recompute_invitations`, el `useMemo` del balance). Las secciones son presentación.
2. Si una sección necesita más de media docena de props sueltas, el corte está mal: se agrupan en un objeto (como `MatchResultData`) o se reagrupa la sección.
3. Nada de queries dentro de las secciones — vale la decisión D-001.

**Contexto**: la regla 7 de CLAUDE.md ("cambios quirúrgicos en MatchDetailPage") existía porque el archivo era intocable. Con las secciones separadas, esa regla ya no aplica igual: se puede trabajar sobre una sección sin leer las otras.

---

## D-025: Iconos de lucide, no emoji

**Decisión**: los iconos de interfaz salen de `lucide-react`. **No se usan emoji como icono** de datos (`📅 🕐 📍 👥 ⭐ 🔎`).

**Contexto**: cada sistema operativo dibuja los emoji distinto, no toman el color del token y no responden al tema claro/oscuro. Las estrellas de la votación además usaban `opacity` para marcar la escala, que se leía pésimo; ahora son estrellas rellenas vs vacías.

**Excepciones deliberadas**: el `⚽` del balón "En vivo" en la barra de navegación y el `⚖️` del panel de balance. Son momentos, no datos.

---

## D-026: El evento abre en una portada

**Decisión**: `/events/:id` abre en una **portada** (`EventOverview`) con el próximo partido primero, después figura y goleador, y los números del evento. Las listas largas —Partidos y Posiciones— viven en dos pestañas a las que se entra desde la portada, y la flecha del header vuelve a ella.

**Contexto**: el próximo partido es lo que casi siempre se busca, y estaba enterrado como un botón dentro de la pestaña "Resumen". `EventSummaryTab` desapareció: su contenido es la portada.

---

## D-027: Los colores de los gráficos salen de variables CSS

**Decisión**: todo SVG usa `var(--pos-*)` en `stroke` y `fill`. **Nada de hex literales** en los charts.

**La escala de valoración** vive en `components/ui/rating.ts`: `ratingTone(value)` devuelve el tramo (`high | good | mid | low | none`), y de ahí salen `ratingColor()` (clase de Tailwind) y `ratingVar()` (variable CSS para SVG).

**Contexto**: antes el color del medidor se resolvía con `ratingColor(v).replace('bg-','')` y una búsqueda en un mapa de hex. Cuando el barrido de tokens cambió `bg-emerald-500` por `bg-accent`, la búsqueda dejó de encontrar la clave y **el medidor pasó a pintar gris para cualquier nota**, sin que nada fallara. Un round-trip clase→string→hex no tiene forma de avisar cuando se rompe.

**Regla**: si un componente necesita un color tanto para una clase como para un atributo SVG, se expone como **dos funciones sobre el mismo `tone`**, nunca derivando una de la otra por manipulación de strings.

---

## D-028: Las clases de formulario son compartidas

**Decisión**: `inputClass`, `inputClassSm`, `labelClass` y `errorClass` viven en `components/ui/form.ts`.

**Contexto**: `inputClass` estaba declarado localmente en 13 archivos, con variantes que ya habían divergido (uno con `placeholder-gray-600` fijo que en tema claro quedaba casi invisible).

**Nota de estructura**: los archivos `.tsx` que exportan componentes **no deben exportar también constantes o helpers** — la regla `react-refresh/only-export-components` lo marca. Por eso `z.ts`, `rating.ts` y `form.ts` son módulos aparte de sus componentes.

---

## D-029: Una sola barra, `AppBar`

**Decisión**: toda la app usa `components/layout/AppBar`. `PageHeader` y `AppHeader` quedan como envoltorios finos (hay 27 usos de `PageHeader` repartidos; no se tocan uno por uno).

**Reglas**:

1. **"Hola," es exclusivo de la Home** y del estado expandido. Al condensarse queda el nombre solo.
2. En pantallas de detalle, la flecha y el título ocupan el lugar del saludo. **Nunca hay dos barras apiladas.**
3. **Chat y alertas solo en las pantallas de pestaña.** En detalle la barra ya lleva flecha, título, las acciones propias y el avatar; dos iconos más la vuelven ilegible en un celular.
4. El avatar **no se muestra en `/profile`**: llevaría a donde ya estás.

**La animación** vive en `hooks/useCondensedHeader`: `requestAnimationFrame` + **histéresis** (condensa a los 48px, expande a los 24). Con un solo umbral, quedarse justo en el borde hace titilar la barra; y sin `rAF`, re-renderiza en cada píxel del scroll.

---

## D-030: Los parámetros del partido salen de la fila, no del código

**Decisión**: el mínimo de jugadores, la cancelación tardía, la ventana de votación y el quórum de la figura son **columnas de `matches`**, con su valor por defecto en `events` (mismo precedente que `confirm_cutoff_hours`: el evento define, el partido hereda, el admin cambia).

`min_players` es **nullable**: `null` significa "el 80% de los cupos", que era la regla fija anterior.

**Los VALORES de los puntos no son configurables** y no deberían serlo: `users.global_points` suma los puntos de todos los eventos de un jugador. Si cada evento definiera su propia escala, ese total sumaría cosas que no son comparables y el ranking global dejaría de significar algo. Lo único que se parametrizó de `match_player_points` es de dónde salen la ventana y el quórum de la votación.

**Regla D-004 sigue en pie**: la ventana y el quórum se leen en el SQL **y** en `utils/matchStats.ts` — si se cambia una, se cambia la otra.

---

## D-031: El formulario se arma con filas

**Decisión**: los formularios largos usan `FormRow` + `FormGroup` (`components/ui/FormRow.tsx`): icono a la izquierda, etiqueta chica arriba, valor abajo, chevron si lleva a algún lado. Los grupos se separan con aire; dentro, hairlines.

**Los pickers de fecha y hora son los nativos** (`<input type="date">` / `type="time">`), sin borde, dentro de la fila. El selector del sistema operativo es mejor que cualquiera que hagamos.

**Cuidado con `watch()` de react-hook-form**: el compilador de React no lo puede memoizar y descarta la optimización de toda la pantalla (`react-hooks/incompatible-library`). Si hace falta el valor de un campo para renderizar, se guarda en estado local y se replica con `setValue`.

**El reparto invitado/espera al crear un partido lo hace la RPC `recompute_invitations`**, no una copia de la regla en el formulario: se insertan todos los miembros como `invited` y la RPC resuelve el corte por prioridad. Antes esta pantalla tenía su propia implementación de la misma regla.
