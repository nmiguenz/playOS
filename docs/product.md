# Producto

## Propósito

PlayOS es el sistema operativo del deporte amateur.

Su objetivo es conectar personas, comunidades e instituciones a través de la práctica deportiva, facilitando la actividad deportiva y construyendo progresivamente una identidad deportiva digital para cada participante.

El producto no está diseñado alrededor de partidos, reservas o estadísticas aisladas.

Está diseñado alrededor de las personas y de su actividad deportiva a lo largo del tiempo.

---

# 1. Problema que resuelve

El deporte amateur genera una enorme cantidad de actividad, pero gran parte de esa actividad ocurre de manera informal, fragmentada y sin continuidad digital.

Los principales problemas iniciales son:

- organizar actividades requiere demasiado esfuerzo;
- las confirmaciones son poco confiables;
- las ausencias pueden hacer que una actividad se suspenda;
- reemplazar participantes es difícil;
- la información deportiva queda dispersa;
- la trayectoria de los jugadores no se conserva;
- las comunidades dependen de herramientas genéricas y conversaciones aisladas.

PlayOS comienza resolviendo el problema más inmediato:

> **hacer que organizar y participar en deporte amateur sea más simple y confiable.**

A partir de esa utilidad, el producto puede comenzar a construir información deportiva longitudinal.

---

# 2. Usuario central

El jugador es el centro del producto.

El jugador no es solamente alguien que utiliza una funcionalidad.

Es la persona alrededor de la cual se acumula la actividad deportiva.

Puede:

- participar en actividades;
- integrar equipos;
- pertenecer a comunidades;
- recibir convocatorias;
- confirmar asistencia;
- organizar actividades;
- construir una identidad deportiva;
- generar reputación;
- descubrir oportunidades.

Un jugador puede asumir diferentes roles dentro del sistema sin perder su identidad única.

---

# 3. Actores del producto

## Jugador

Es el actor central de PlayOS.

Su actividad deportiva genera información que se acumula a lo largo del tiempo.

---

## Organizador

Es un jugador que asume la responsabilidad de organizar una actividad deportiva.

PlayOS debe reducir el esfuerzo necesario para:

- crear actividades;
- convocar participantes;
- gestionar confirmaciones;
- organizar equipos;
- resolver ausencias;
- gestionar reemplazos;
- registrar lo ocurrido.

Organizar deporte debe ser rápido, claro y de baja fricción.

---

## Equipo

Representa una agrupación de jugadores que comparte una identidad colectiva y puede participar recurrentemente en actividades deportivas.

Puede existir independientemente de un partido concreto y conservar historial.

---

## Club

Representa una organización deportiva que puede agrupar jugadores, equipos y actividades.

Las capacidades avanzadas para clubes forman parte de la evolución futura del producto y deben construirse sobre información deportiva real y consistente.

---

## Comunidad

Representa el conjunto de personas y organizaciones que interactúan recurrentemente alrededor de una actividad deportiva.

La comunidad es uno de los principales activos de PlayOS.

Las funcionalidades deben fortalecer las relaciones, la continuidad y la actividad de las comunidades.

---

# 4. Actividad deportiva

La actividad deportiva es el núcleo operativo del producto.

Puede manifestarse como:

- partido;
- entrenamiento;
- torneo;
- clínica;
- prueba;
- actividad recreativa;
- otras formas de práctica deportiva.

El producto debe diferenciar claramente entre intención y realidad.

El flujo conceptual es:

```text
Intención
    ↓
Evento
    ↓
Convocatoria
    ↓
Confirmación
    ↓
Actividad realizada
    ↓
Participación
    ↓
Datos deportivos
```

Una intención no equivale a actividad realizada.

Una convocatoria no equivale a participación.

Una confirmación no equivale a asistencia.

Esta distinción es fundamental para la calidad y confiabilidad de los datos.

---

# 5. Partido

El partido es un tipo específico de evento.

Puede generar:

- participación;
- asistencia;
- equipos;
- resultado;
- posiciones;
- estadísticas;
- historial.

Sin embargo, el partido no es el centro conceptual del producto.

El partido es una instancia temporal.

La identidad deportiva del jugador es longitudinal.

> **El partido es una instancia de actividad. La identidad deportiva es el activo que permanece.**

---

# 6. Experiencia principal

El ciclo principal de PlayOS es:

```text
Organizar
    ↓
Convocar
    ↓
Confirmar
    ↓
Participar
    ↓
Registrar actividad
    ↓
Construir identidad
    ↓
Generar confianza
    ↓
Descubrir oportunidades
    ↓
Volver a participar
```

Este ciclo debe generar valor tanto para el jugador como para el ecosistema.

El objetivo inicial no es maximizar funcionalidades.

Es lograr que las personas puedan practicar deporte de manera recurrente y con menos fricción.

---

# 7. Datos como consecuencia de la actividad

PlayOS no debe diseñarse alrededor de la recolección de datos.

Debe diseñarse alrededor de la actividad deportiva.

Los datos deben aparecer como consecuencia natural del uso.

Ejemplo:

```text
Jugador participa
      ↓
Se registra la participación
      ↓
Se actualiza el historial
      ↓
Se acumulan señales de actividad
      ↓
Se fortalece la identidad deportiva
```

Siempre que sea posible, debe preferirse:

> **capturar información automáticamente a partir de una acción real**

antes que:

> **pedir al usuario que complete información adicional.**

La actividad real debe ser la fuente primaria de información del sistema.

---

# 8. Identidad deportiva

La identidad deportiva se construye progresivamente a partir de la actividad acumulada.

Puede incluir:

- historial;
- deportes;
- posiciones;
- equipos;
- clubes;
- participaciones;
- regularidad;
- estadísticas;
- evolución;
- reputación.

La identidad no es una ficha estática.

Es una representación longitudinal de la trayectoria deportiva de una persona.

Una única actividad no define a un jugador.

El valor surge de la acumulación de señales a través del tiempo.

---

# 9. Reputación

La reputación representa la confianza construida mediante comportamientos observables dentro del ecosistema.

Puede considerar señales como:

- asistencia;
- regularidad;
- cumplimiento de compromisos;
- participación sostenida;
- actividad histórica.

La reputación no debe depender exclusivamente de información declarada por el usuario.

Debe construirse progresivamente sobre actividad real y consistente.

---

# 10. Capas de evolución del producto

PlayOS evoluciona desde la utilidad inmediata hacia la inteligencia y las oportunidades.

## Capa 1 — Organización

La primera función del producto es hacer posible que las personas practiquen deporte con menos fricción.

Incluye capacidades como:

- organización de partidos;
- equipos;
- convocatorias;
- confirmaciones;
- reemplazos;
- lugares;
- horarios;
- gestión de participantes.

### Objetivo

Crear uso recurrente.

La primera validación del producto es que las personas vuelvan a utilizar PlayOS para organizar y participar en actividades deportivas.

---

## Capa 2 — Identidad deportiva

Cuando existe actividad recurrente, PlayOS puede comenzar a construir una identidad deportiva digital.

La identidad se forma a partir de información acumulada a lo largo del tiempo.

### Objetivo

Convertir actividad deportiva dispersa en una historia deportiva persistente.

---

## Capa 3 — Inteligencia

Cuando existe suficiente información consistente, PlayOS puede utilizarla para generar inteligencia.

Ejemplos:

- balance de equipos;
- predicción de ausencias;
- recomendaciones;
- comparación relativa;
- análisis de rendimiento;
- detección de patrones;
- proyecciones.

La inteligencia artificial debe ser una consecuencia de la existencia de datos útiles.

No debe convertirse en una excusa para recolectar datos innecesarios.

### Objetivo

Utilizar la información acumulada para mejorar la experiencia deportiva.

---

## Capa 4 — Oportunidades

La identidad deportiva y los datos acumulados pueden permitir conectar jugadores con nuevas oportunidades.

Ejemplos:

- descubrimiento de jugadores;
- scouting;
- conexión con clubes;
- búsqueda de perfiles;
- invitaciones;
- competencias;
- oportunidades deportivas.

Las oportunidades deben surgir de la actividad y la reputación construidas dentro del ecosistema.

### Objetivo

Convertir la identidad deportiva en oportunidades reales.

---

## Capa 5 — Expansión

Una vez consolidado el modelo, PlayOS puede extenderse hacia nuevos contextos.

Posibles áreas:

- otros deportes;
- wearables;
- GPS;
- sensores;
- educación deportiva;
- sponsors;
- seguros;
- programas corporativos;
- instituciones deportivas.

Estas capacidades son futuras y no deben condicionar innecesariamente el MVP.

---

# 11. Ciclo de valor

PlayOS debe crear un círculo virtuoso:

```text
Más actividad
      ↓
Más información
      ↓
Mejor identidad deportiva
      ↓
Mayor confianza
      ↓
Mejores conexiones
      ↓
Más oportunidades
      ↓
Mayor valor para el jugador
      ↓
Más actividad
```

A nivel del ecosistema:

```text
Más jugadores
      ↓
Más comunidades
      ↓
Más actividades
      ↓
Más participación
      ↓
Más datos
      ↓
Mayor valor del ecosistema
      ↓
Más jugadores
```

El crecimiento del producto y el crecimiento del ecosistema deben reforzarse mutuamente.

---

# 12. Recurrencia

La primera etapa de PlayOS debe priorizar el uso recurrente.

No alcanza con que una persona utilice la plataforma una vez.

El objetivo es que PlayOS se convierta en parte de la rutina deportiva.

La organización debe ser suficientemente simple como para que volver a utilizar PlayOS sea más fácil que volver al método anterior.

La recurrencia es una condición necesaria para construir datos longitudinales.

---

# 13. Efecto red

El producto debe generar valor creciente a medida que aumenta la participación.

Más jugadores pueden generar:

- más actividades;
- más comunidades;
- más equipos;
- más información;
- más confianza;
- mejores recomendaciones;
- más oportunidades.

Cada nuevo participante puede aumentar el valor del ecosistema.

Las funcionalidades deben evaluarse también por su capacidad de fortalecer estas relaciones.

---

# 14. Experiencia del usuario

La experiencia debe priorizar:

1. utilidad inmediata;
2. baja fricción;
3. claridad;
4. velocidad;
5. recurrencia;
6. valor acumulativo.

El usuario no debería necesitar comprender la complejidad interna del sistema para utilizar PlayOS.

La tecnología debe desaparecer detrás de una experiencia simple.

---

# 15. Principio de priorización

Cuando haya que decidir qué construir primero, debe priorizarse aquello que:

1. resuelva un problema real;
2. facilite la práctica deportiva;
3. aumente la recurrencia;
4. genere actividad real;
5. produzca información útil;
6. fortalezca la identidad deportiva;
7. aumente el valor del ecosistema.

Una funcionalidad sofisticada que no genera actividad tiene menor prioridad que una funcionalidad simple que hace que las personas vuelvan a jugar.

---

# 16. Qué no debe optimizarse prematuramente

En las primeras etapas no deben priorizarse:

- estadísticas avanzadas sin suficiente actividad;
- inteligencia artificial sin datos suficientes;
- gamificación sin utilidad real;
- funcionalidades sociales que no fortalezcan la actividad;
- automatizaciones complejas que puedan resolverse de forma simple;
- capacidades B2B antes de validar el uso de jugadores y comunidades;
- expansión a múltiples deportes antes de validar el modelo inicial.

Primero debe existir actividad real y recurrente.

Después se construye inteligencia sobre ella.

---

# 17. Evolución del producto

La evolución conceptual de PlayOS es:

```text
Utilidad
    ↓
Actividad
    ↓
Recurrencia
    ↓
Datos
    ↓
Identidad
    ↓
Inteligencia
    ↓
Oportunidades
    ↓
Infraestructura
```

No debe intentarse construir las capas superiores antes de validar las inferiores.

La inteligencia depende de los datos.

Los datos dependen de la actividad.

La actividad depende de que el producto sea útil.

---

# 18. Regla fundamental del producto

> **Primero utilidad, después estética.**
>
> **Primero datos reales, después inteligencia.**
>
> **Primero organización, después rendimiento.**
>
> **Primero hábitos semanales, después escala.**

Estas prioridades definen la evolución de PlayOS.

---

# 19. Relación con otros documentos

Este documento define qué producto estamos construyendo, cómo genera valor y cómo debe evolucionar.

Para evitar duplicación:

- `vision.md` define **por qué existe PlayOS**.
- `principles.md` define **cómo toma decisiones PlayOS**.
- `glossary.md` define **qué significa cada concepto**.
- `domain-model.md` define **cómo se relacionan los conceptos**.
- `product.md` define **qué producto estamos construyendo y cómo genera valor**.
- `roadmap.md` definirá **qué se construye y cuándo**.
- `database/schema.md` definirá **cómo se representan técnicamente los conceptos**.
- `architecture/*.md` definirá **cómo se implementa el sistema**.

Cuando exista una contradicción entre una funcionalidad concreta y este modelo de producto, debe revisarse primero si la funcionalidad está alineada con el propósito y los principios de PlayOS.
