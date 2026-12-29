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

---

## D-032: Alerta derivada vs aviso guardado

**Decisión**: son dos cosas distintas y por eso se construyen distinto.

|            | Aviso (`notifications`)        | Alerta (`usePendingActions`)              |
| ---------- | ------------------------------ | ----------------------------------------- |
| Qué es     | Algo que **pasó**              | Algo que **te espera**                    |
| Dónde vive | Fila en la base, con `read_at` | En ningún lado: se deriva del estado real |
| Se va      | Cuando lo leés                 | Cuando lo resolvés                        |
| Ejemplo    | "Se confirmaron los equipos"   | "Te falta responder al martes"            |

**Por qué las alertas no se guardan**: si "te falta responder" fuera una fila, todos los caminos que cambian la asistencia —el botón "Voy" de la Home, el detalle del partido, el panel del admin, `recompute_invitations`, la promoción desde la espera— tendrían que acordarse de resolverla. Alcanza con que uno se olvide para que la campana mienta. Es la forma exacta de dos bugs que ya tuvimos: el `upsert` que degradaba admins y el resultado que contradecía al ganador. **Dos fuentes de verdad para un mismo hecho.**

**La Home y la campana leen el mismo hook.** "Necesita tu atención" ya no calcula lo suyo: `hooks/usePendingActions.ts` es la única definición de qué es un pendiente. Lo único que la Home agrega es el "Después" —un descarte en memoria— y los botones de resolver en la propia fila.

**Los avisos los generan triggers, no el cliente.** Porque el cambio muchas veces no lo hace una pantalla: `recompute_invitations` mueve gente de la espera, el veedor anónimo finaliza el partido, un admin edita desde otro lado. Un trigger los cubre a todos. Son los primeros triggers sobre `matches` y `match_participants`.

**El texto no se guarda**: la fila lleva `kind` + ids, y `utils/notificationCopy.ts` arma la frase. Cambiar una redacción es un deploy y no una migración, y el castellano de los avisos queda al lado del resto de la copy.

**Los puntos del aviso "cerró el partido" se piden en vivo** (RPC `my_match_points`), no se copian en `data`. Guardarlos los dejaría desfasados de la tabla del partido en cuanto llegaran los votos — el mismo problema que se acaba de describir. En `data` van solo los datos que después no se pueden reconstruir: el horario viejo de un partido que se movió, el nombre del que se bajó.

**`notifications` tiene la primera política RLS por usuario del esquema.** El resto de las tablas es `select using (true)`; los avisos de uno no son de todos. El cliente **no puede insertar ni borrar**, y del propio aviso solo puede tocar `read_at` (GRANT por columna, mismo patrón que `users.global_points`).

**Idempotencia por índice único** `(user_id, kind, match_id)` sobre los tipos que tienen que salir una sola vez. Es lo que permite que el cron corra cada hora sin repetir un recordatorio. `match_moved` queda afuera a propósito: un partido se puede mover dos veces.

**Realtime también en `notifications`** (amplía D-018, que decía "solo goles" y ya estaba desactualizada: `match_participants`, `player_ratings` y `event_members` también lo usan). Hay que agregar la tabla a la publicación `supabase_realtime`: en las tablas nuevas viene apagado, y sin eso la campana anda pero solo al recargar.

**La campana es su propio componente** (`components/notifications/NotificationBell.tsx`) y no parte de `AppBar`: la barra se monta en todas las pantallas, incluidas las de detalle donde la campana no se muestra. Con los hooks en la barra, cada partido que abrís dispararía las consultas de los avisos sin que nadie las mire.

**`pg_cron` es el primer proceso programado del proyecto** (`notifications_cron.sql`), y hay que habilitarlo a mano en Database → Extensions. Hasta ahora todo lo que dependía del reloj se calculaba cuando alguien abría la pantalla: el aviso de "faltan jugadores" solo aparecía si el organizador entraba al partido en la media hora justa.

**La campana y el chat abren un `Drawer`, no un `Sheet`.** Una hoja que sube desde abajo se lee como un cartel de alerta: algo que interrumpe y que hay que despachar. El cajón lateral entra desde la derecha, ocupa todo el alto y parte del ancho, y el pedazo de app que sigue viéndose al costado es lo que avisa que no te fuiste a otra pantalla. Arriba a la derecha va el icono de lo que abriste (campana o mensaje), y cierra con la X, tocando afuera o con Escape.

**El `Drawer` va en un portal a `document.body`, y no es opcional.** `AppBar` tiene `backdrop-blur`, y un `backdrop-filter` distinto de `none` convierte al elemento en **bloque contenedor de sus descendientes `fixed`**. Montado adentro del header, el `inset-0` del cajón se medía contra el header y el panel salía del alto de la barra — y además quedaba encerrado en el contexto de apilamiento del header, por debajo de la escala de `z.ts`. Lo mismo vale para cualquier ancestro con `transform` o `filter`.

Queda **montado siempre** y se corre fuera de pantalla cuando está cerrado: es lo que hace que la transición ande en los dos sentidos sin llevar la cuenta de la animación con estado. `inert` se encarga de que, cerrado, no exista para el teclado ni para un lector de pantalla.

---

## D-036: El push, y el texto en un solo lugar

**Decisión**: los avisos salen además al teléfono. Ver `docs/push-setup.md` para ponerlo en marcha.

**El trigger es de STATEMENT, no de fila.** `notify_users` inserta con un solo `insert ... select`, así que un partido de 22 avisados dispara **una** llamada a la edge function y no veintidós. `pg_net` no espera la respuesta, así que la escritura del usuario no queda colgada de que el push salga.

**La edge function no escribe prosa.** Manda `kind`, los ids y un contexto mínimo; el **service worker** arma la frase con `notificationCopy()`, el mismo módulo que usa la campana. Si el título se armara del lado del servidor, el castellano de los avisos quedaría escrito dos veces y se desincronizaría en la primera corrección de redacción — que es exactamente el problema de la regla D-004.

**El service worker pasó a ser propio** (`src/sw.ts`, `strategies: 'injectManifest'`): uno generado no puede recibir push. Con eso, **el precache pasa a ser responsabilidad nuestra**. La app se usa en la cancha con mala señal, así que romperlo es romper el motivo por el que es PWA.

**La suscripción es por DISPOSITIVO, no por cuenta.** El mismo usuario en el celular y en la compu son dos filas, y el `endpoint` que da el navegador es lo que las separa — por eso es único y el alta va por `upsert`.

**En iPhone el push existe solo con la app instalada** en la pantalla de inicio. No es un bug: la fila de activación lo dice en vez de dejar que el usuario lo descubra.

**El permiso se pide con un toque**, nunca al montar: los navegadores bloquean el `requestPermission()` automático.

**La clave privada VAPID nunca va al repo**: vive como secret de Supabase. La pública sí viaja al cliente, que es para lo que está.

### Tres avisos más

Se sumaron **se completó el partido**, **arrancó el partido** y **se sumó alguien al evento**. Dos cosas que no son obvias:

1. **El que completa el partido sí se entera.** La regla general es no avisarle a quien causó el cambio, pero acá el que confirma **es** el que llenó los cupos y esa es su buena noticia. `notify_users` tiene un `p_include_actor` que usa solo este aviso.
2. **"Se sumó alguien" no puede ir al índice de una-sola-vez.** Ese índice es por `(user_id, kind, event_id)` y ahí `user_id` es **el que recibe**: con este aviso adentro, el admin recibiría al primero que se suma y a ninguno más.

**Fuera de alcance**: preferencias por tipo de aviso —primero hay que ver cuáles molestan, y el push las va a volver urgentes—, el aviso de insignia nueva, y agrupar varios push del mismo partido en uno.

---

## D-033: Hora de pared vs instante

**Decisión**: `match_date` + `start_time` son **hora de pared** de donde se juega. Todo lo que las compare contra "ahora" tiene que estar en la zona local, de los dos lados.

**El bug**: Supabase arranca en **UTC** y Argentina es UTC−3, así que el reloj de la base iba tres horas adelantado. `recompute_invitations` daba por pasado el cierre de confirmación 3 h antes (en un partido de 21:00 con plazo de 6 h, el corte caía a las 12:00 en vez de las 15:00) y `veedor_start_match` dejaba arrancar el partido 3 h antes de tiempo.

Del lado del cliente pasaba lo mismo por otro camino: `new Date().toISOString().slice(0, 10)` devuelve la fecha **UTC**, así que **a partir de las 21:00 el "hoy" se pasaba al día siguiente**. Un partido de esta noche a las 22:00 quedaba con `match_date < today`: desaparecía de "Próximos" y salía como _"¿Se jugó este partido?"_ una hora antes de jugarse. En fútbol amateur argentino, donde casi todo arranca 21:00 o más tarde, pasaba seguido.

**Las dos mitades van juntas.** Estaban las dos mal en la misma dirección, o sea que estaban de acuerdo entre sí. Arreglar solo una las desincroniza y queda peor.

**Reglas**:

1. **Fecha suelta → `isoDate()`** de `utils/formatters.ts`. Nunca `toISOString().slice(0, 10)`, que es la fecha UTC.
2. **Instante → `toISOString()` completo**, y esto está bien: `started_at`, `finished_at`, `read_at`, `teams_confirmed_at` son `timestamptz` y no dependen de ninguna zona.
3. En el SQL, `localtimestamp` y `current_date` solo se comparan contra hora de pared. La zona se fija en la base **y además en cada función que lo hace** (`alter function … set timezone`, ver `timezone.sql`), para que sigan siendo correctas si el ajuste de la base se pierde en un restore.

---

## D-034: El reloj en vivo va en su propio componente

**Decisión**: el partido que se está jugando se ve en la Home con reloj, marcador y el gol recién convertido (`components/match/LiveScore.tsx`), leyendo los goles por realtime (`hooks/useLiveGoals.ts`).

**La fila es la misma que la de `EventMatchesTab`**: rail con el horario a la izquierda separado por un hairline, los equipos apilados en el medio, el marcador a la derecha. Es el formato de SofaScore y ya estaba en la app; acá el rail muestra el **minuto del partido** en lugar de la fecha y el marcador va en `text-live`. El punto de color hace de escudo, que PlayOS no tiene.

El minuto sale de `useElapsed`, que es el mismo número que se le estampa a un gol: si el rail dice `32'`, un gol cargado en ese momento queda en `32'`. Antes ese `Math.floor(seconds / 60)` estaba escrito tres veces.

**Por qué es un componente aparte y no un pedazo de `HomePage`**: el reloj cambia estado **una vez por segundo**. Metido en la Home, la pantalla entera —la tira de la semana, los pendientes, tus números, el FAQ— se repintaría 60 veces por minuto durante todo el partido. Aislado, el que se repinta es el reloj y nada más. Es la misma razón por la que `useCondensedHeader` usa `rAF` en vez de `setState` por píxel (D-029).

**`hooks/useElapsed.ts` es la única definición del reloj**, y la usan la Home y `LiveMatchPage`. Con una copia en cada una, el mismo partido podía verse en tiempo de un lado y en adicional del otro. Devuelve además `now` —el "ahora" de cada tick— para que quien lo use pueda vencer cosas sin montar su propio timer y sin llamar a `Date.now()` en el render, que `react-hooks/purity` marca como impuro.

**El gol se muestra por dos motivos, y con uno solo no alcanza**:

1. **Llegó por el canal mientras mirabas.** Es el caso principal y no depende de ningún reloj: anda aunque el teléfono tenga la hora corrida (ver D-033).
2. **Se convirtió hace menos de un minuto** (`created_at`). Cubre al que abre la app justo después: lo agarra por lo que le queda.

Se oculta solo porque el componente ya se re-renderiza cada segundo: **no hay ningún `setTimeout`**.

**El destello se decide en el callback del canal, no en el render**, y recordando **todos** los goles vistos, no solo el último: el organizador puede deshacer un gol, y con "el último" alcanzaba para que al borrar uno el anterior volviera a ser el último y destellara de nuevo, como si acabaran de convertirlo.

**Sin partido en vivo la Home no cambia**: `useLiveGoals(null)` no abre canal ni consulta nada, y los cupos del hero tampoco se piden cuando el partido ya arrancó, porque no se muestran.

---

## D-035: La placa y la pechera

**Decisión**: los equipos se identifican por **color de pechera**, y lo más importante de cada pantalla vive en una **placa** verde noche.

### La pechera

En el fútbol amateur los equipos no tienen escudo: tienen color de pechera. Nadie dice "el equipo A", dicen "los de naranja". Cada evento elige dos al crearse (`events.bib_a` / `bib_b`) y el partido los hereda (`matches.bib_a` / `bib_b`), igual que ya heredaba cancha, horario y los parámetros de `match_settings.sql`.

**Se guarda el id, no el color**: `'naranja'`, no `'#F25C05'`. Corregir un tono que se ve mal en el tema oscuro es un deploy en `utils/bibs.ts`, no una migración de datos.

**Nullable a propósito**: un evento viejo cae en el par por defecto del lado del cliente. Ningún backfill.

**`teamName()` es el único lugar que decide cómo se llama un equipo.** Manda el nombre que puso el organizador; si no hay, cae en el color de la pechera. Cambió de firma —recibe el partido, no dos strings— justamente para que el compilador encontrara los 21 llamados y ninguna pantalla se quedara diciendo "Local".

**Dos reglas que la hacen funcionar en los dos temas**:

1. **La pechera es una MARCA, nunca texto de color.** El nombre va al lado en `text-fg` normal. Así el amarillo no tiene que ser legible como texto, solo visible como mancha, y el contraste se resuelve una sola vez.
2. **El escudo lleva un anillo de 1 px**, y sobre la placa va adentro de un **círculo claro** — que es lo que hace SofaScore con los escudos de los clubes sobre fondo oscuro. El anillo salva la pechera blanca sobre canvas claro; el círculo salva la negra sobre la placa.

**El escudo va en SVG** (`components/ui/Bib.tsx`), no como imagen: se recolorea con el color del evento, escala, sirve en los dos temas y no suma peso al service worker.

### La placa

`--pos-slab` y `--pos-on-slab` son **fijos en los dos temas**, igual que `--pos-live-solid`. La placa se mira de lejos y de costado, en un estacionamiento antes de entrar.

**Adentro de la placa no sirve `text-fg`**, que sigue al tema: todo va con `text-on-slab`. Por eso `SlotMeter` tiene un prop `onSlab` y existe `SlabButton` — el acento del tema no contrasta ahí. Es el mismo error que ya cometimos con los chips sobre la cancha y con la foto del ganador.

`MatchSlab` es un solo componente con dos caras porque son el mismo objeto en dos momentos: antes muestra los escudos y cuánta gente falta; jugándose, el minuto, el marcador y el gol recién convertido. Lo usan la Home, la portada del evento y el detalle del partido.

### Una barra promete un techo

En el perfil, los conteos —partidos, goles, puntos— van en **tarjeta**; solo van en **barra** los datos con un máximo real: la valoración sobre 5 y la asistencia sobre 100%. "24 partidos" no es una fracción de nada. La regla está escrita en `components/ui/StatBar.tsx`.

### La cronología

Era dos columnas —local a la izquierda, visitante a la derecha— y en un celular quedaba media pantalla vacía por fila. Ahora es una línea de tiempo: minuto, nodo y nombre, de arriba abajo. Adentro del nodo va **el escudo de la pechera**, no una pelota: se ve de qué equipo fue el gol sin leer.

**El vivo del organizador y del veedor no cambió**: conserva la cancha, los botones de gol, deshacer y finalizar.

**Un DELETE no llega por realtime si el canal filtra por una columna que no es la clave.** Postgres manda al WAL solo la clave primaria de la fila borrada, así que Realtime no puede evaluar `match_id=eq...` y descarta el evento. Por eso deshacer un gol no se veía en ningún otro lado. Se arregla con `alter table goals replica identity full` (`goals_replica_identity.sql`), que hace que el WAL lleve la fila vieja completa. **Y del lado del cliente, el que borra recarga**: confiar en el eco del propio canal es lo que hacía que el marcador no se moviera hasta salir y volver a entrar.

**`final_score` recién se escribe al cerrar el partido.** Cualquier lista que muestre el marcador de uno en juego tiene que contar los goles, no leer ese campo: la de partidos del evento mostraba un guion donde iba cómo iba (`hooks/useLiveScores.ts`). Las de historial —perfil, historial del evento— leen `final_score` y está bien, porque solo listan partidos terminados.

---

## D-037: El push confiable, la alerta que se borra, y la cancha según lo declarado

### El lote de push se RECLAMA, no se lee

`send-push` leía `where pushed_at is null` y marcaba todo al final. Entre esas dos cosas hay una transacción entera, y el disparador es un trigger de statement: alcanza con que el cron esté corriendo mientras alguien confirma para que **dos invocaciones lean el mismo lote** y el aviso llegue dos veces. Ahora `claim_push_batch()` (`push_delivery.sql`) marca y devuelve en una sola sentencia, con `for update skip locked`.

**Marcar primero es lo que permite el reintento.** Antes, un 429 de FCM o un timeout marcaba `pushed_at` igual: el aviso se perdía para siempre y sin dejar rastro. Ahora vuelve al pozo (`pushed_at = null`) **solo** si nadie lo recibió y el fallo puede pasar. Un 404/410 no cuenta como fallo del aviso: es un teléfono que ya no existe, y esa suscripción se borra.

**El reintento tiene ventana: 30 minutos.** Sin tope, un endpoint roto se reintenta para siempre; y media hora tarde, un "hoy jugás" ya no sirve.

**La función se re-encola sola** cuando el lote llegó a 200 o quedó algo para reintentar, con corte a las 5 vueltas. Antes, lo que pasaba de 200 esperaba al próximo aviso que alguien generara, que podía ser al día siguiente.

**El trigger no dispara si el insert no insertó nada.** `notify_users` corre con `on conflict do nothing`, y `notify_scheduled()` lo llama dentro de cinco loops sobre partidos: cada corrida horaria hacía decenas de `net.http_post` para no mandar nada. Se resuelve con `referencing new table as ins` y un `perform 1 from ins limit 1` al principio de la función. **La condición va en el cuerpo, no en un `when`**: PostgreSQL no admite tablas de transición en el `when` de un trigger de sentencia.

**Los puntos del partido cerrado viajan en el push.** Es la única grieta que tenía D-036: el módulo de texto era uno solo pero el contexto no, y el teléfono decía "Cerró el partido" mientras la campana decía "Cerró el partido: +3 puntos". No se pueden pedir desde la edge function —`my_match_points()` se apoya en `auth.uid()` y ahí solo hay service key—, así que los devuelve `claim_push_batch` llamando a `match_player_points()`, la misma que alimenta la tabla del partido.

### Borrar una alerta: se oculta, no se borra

**`dismissed_at`, no `delete`.** Los índices únicos `notifications_once_*` son los que evitan que un aviso se repita. Borrar la fila libera esa marca, y los avisos que nacen del reloj —`reminder_today`, `admin_low_players`, `admin_unclosed`— se vuelven a insertar en la corrida siguiente del cron porque la condición sigue siendo cierta. Se leería como que el borrado no anda. La limpieza de verdad ya existe: el barrido a los 60 días.

**El descarte de un PENDIENTE no va a la base, va a `localStorage`** (`utils/dismissedPending.ts`). Una alerta de "Te esperan" no existe como fila (D-032): guardar su descarte sería guardar un pendiente resuelto a mano, que es justo lo que esa decisión evita. Y no cambia nada del mundo —el partido sigue sin cerrarse—, así que no merece viajar.

**Solo se descarta lo VENCIDO**: "podés valorar" y "partido sin cerrar", que miran al pasado y no se van solas. Lo que mira al futuro —te falta responder, faltan jugadores, faltan los equipos— **no se puede descartar**: se deriva del estado y volvería en el próximo render. La lista está en `isDismissablePending()`.

**Se borra el grupo entero.** La fila de "Novedades" colapsa todos los avisos del mismo partido (`groupByTarget`); sacar solo la cabeza haría aparecer una novedad vieja en su lugar.

**El swipe está escrito a mano** (`components/ui/SwipeToDismiss.tsx`), con Pointer Events y un `transform`. El proyecto no tiene librería de gestos —el único arrastre es el de la cancha, con `@dnd-kit`— y traer una entera para un swipe de una sola pantalla no se paga. Dos detalles que no lo son: el **eje se decide a los 8 px** y recién ahí se captura el puntero (capturándolo en el `down`, el cajón deja de scrollear con el dedo), y **un arrastre no es un click**. El botón "×" del hover tampoco es adorno: sin él, eliminar sería una función solo para dedos.

### La cancha: menos de 6 por equipo son DOS líneas

`generateFormations` armaba siempre tres filas, así que un fútbol 5 se paraba `1-1-2`. En una cancha de cinco no hay tres líneas: se juega **2-2, 3-1 o 1-3**. `linesFor(size)` es el único lugar que lo decide, y de ahí salen el selector, el default y la validación.

**Eso también migra los partidos viejos, sin SQL.** `fitFormation` ahora exige que la formación guardada tenga la cantidad de líneas del tamaño actual, además de sumar. Un `1-1-2` guardado deja de encajar y el partido se redibuja en dos líneas solo.

**La formación sale del plantel** (`squadFormation`): cuenta las posiciones declaradas y las escala al tamaño del equipo. Antes el default era `generateFormations()[0]`, o sea el primero alfabético: **`1-1-3`**, un defensor y tres delanteros. Se calcula sobre **todos los confirmados** y no por equipo, porque quién va a cada equipo se decide después y las dos pantallas que dibujan la cancha —el tablero y la previa del detalle— tienen que llegar a la misma formación para que los `slot_index` coincidan.

**Dónde se para cada uno es un solo `sort`**: primero la posición declarada, y a igualdad sube el que más goles y puntuación tiene (`orderByDepth`). De ahí sale sola la regla que se pedía: en un fútbol 5 parado 2-2 con tres defensores, los dos de menos goles y puntos se quedan atrás y el tercero pasa arriba. **No hay ninguna rama especial para ese caso** — y si el plantel da 3-1, los tres se quedan atrás, que es lo que declararon.

`placeByDepth` lo usan los dos caminos: el reparto al azar de `autoAssign` y el balanceado de `teamBalance`. En el balanceado reemplazó a una matriz de "roles cercanos" que, en una formación de dos líneas —que no tiene mediocampo—, mandaba **al fondo a todos los mediocampistas**.

**Fuera de alcance**: deshacer un borrado, preferencias por tipo de aviso (sigue igual que en D-036), y métricas de entrega del push.

---

## D-042: La card compartible se dibuja sola (SVG en canvas), y no lleva a quien pidió que lo borren

### Por qué no hay librería

`html2canvas` y `html-to-image` pesan entre 40 y 200 kB para reimplementar, mal, el layout de un navegador sobre un DOM que después hay que maquetar aparte igual. La card no es una pantalla de la app: es una pieza de 1080×1920 con ocho textos y dos círculos. Se escribe como SVG (`utils/shareCard.ts`), se rasteriza en un canvas y sale PNG. Cero dependencias nuevas.

### Tres cosas que se ven como bugs y no lo son

**La foto NO va adentro del SVG.** Un `<image href="https://…">` dentro de un SVG que se rasteriza en un `<img>` no carga nunca: el SVG queda en modo *secure static*, sin acceso a red, y no hay error — sale el hueco vacío. Por eso la foto se baja aparte y se dibuja en el canvas **antes** de la capa SVG, que la funde con la placa con un gradiente.

**Las fuentes tampoco se heredan.** El SVG rasterizado no ve el CSS del documento: sin `@font-face` embebido, la card sale en la fuente del sistema. Archivo e IBM Plex Mono van en base64 adentro del propio SVG, bajadas recién en el click — no pesan en el bundle porque entran por `?url`, y si fallan la card igual sale.

**Todo se baja con `fetch` → `Blob` → `createImageBitmap`, nunca con `<img crossOrigin>`.** Si el bucket no manda CORS, el `<img>` ensucia el canvas y el error aparece recién en `toBlob()`, al final de todo y sin manera de recuperarse. Con `fetch` el fallo es limpio y temprano: la card sale sin foto.

### El texto se mide a mano

El SVG no corta ni envuelve texto. `measure()` estima el ancho en `0.56em` por carácter **más el `letter-spacing`**, que en los títulos espaciados pesa más que la letra misma. De ahí salen el recorte con elipsis y el ancho del subrayado del ganador. No es exacto y no tiene que serlo: errar por poco sobra un carácter.

El separador del marcador es una barra dibujada y no un guion: a 170px el guion de la mono cae a la altura de la x y queda flotando muy por debajo del centro de los dígitos.

### La card es fija en los dos temas

Usa la placa (`--pos-slab`), que ya es fija a propósito (D-035). La card se mira en Instagram, no adentro de la app: no tiene por qué cambiar según el tema del que la generó.

### Quien pidió que le borren los datos no aparece

`data_removed` se filtra al armar los datos de la card. Adentro de la app su fila dice "Datos eliminados por el jugador"; esta imagen sale hacia una story y ahí no hay forma de desdecirse.

**OJO, esto sigue abierto**: `computeMvps()` y `topScorers()` NO filtran `data_removed`, así que en la pantalla de resultado ese jugador sigue apareciendo con nombre y apellido como figura o goleador. No se arregla acá porque `computeMvps` alimenta `pointsMvpIds` y tocarlo cambia los puntos, que tienen que seguir coincidiendo con el SQL (D-004).

**Fuera de alcance**: QR (necesita un encoder y eso es bundle), y deep link al partido — `/matches/:id` pide sesión, así que el que ve la story choca con un login. La card lleva el dominio hasta que exista la landing pública.

---

## D-043: Lo privado de `users` va por GRANT, y el rol de admin lo cuida un trigger

**Decisión**: `email`, `date_of_birth`, `latitude` y `longitude` no tienen permiso de lectura para el cliente. Los propios salen de `my_private_profile()`. La migración es `privacy_and_roles.sql`.

**Por qué GRANT y no una policy**: RLS filtra filas, no columnas. Con `using (true)`, cualquier registrado leía el email de todos.

**La edad ajena ya no se muestra**: publicarla a diario termina revelando el cumpleaños. Solo se ve en la ficha propia.

**Entrar con username pasa por la edge function `login-with-username`**: la RPC anterior le daba el email de cualquier username a quien preguntara, incluso sin sesión.

**El rol de admin lo cuida un trigger y no solo una policy**: una policy de UPDATE no compara la fila vieja con la nueva. Además, el trigger vale aunque en producción exista otra policy permisiva que no esté en el repo. Un admin que se fue y vuelve por su cuenta entra como miembro.

---

## D-044: El partido jugado se cuenta igual que el que se viene

- **"Local" y "Visitante" nunca son un nombre.** El tablero los guardaba solo al confirmar los equipos. Ahora guarda null y `customTeamName()` ignora los que ya están en la base, sin migrar datos.
- **La línea de tiempo es un punto por gol.** Solo llevan etiqueta los cambios de líder y las remontadas (volver de 2 o más), que salen de `utils/goalMoments.ts`. Si faltan goles cargados no se cuenta ninguno: sería inventar.
- **Con los equipos definidos se dibuja `LivePitch` con lo guardado**, no el tablero: ante un ausente, el tablero caía en un reparto nuevo y mostraba equipos que no jugaron.
