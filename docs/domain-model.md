# Modelo de Dominio de PlayOS

Este documento define cómo se relacionan los principales conceptos del dominio de PlayOS.

Su objetivo es proporcionar un modelo mental común para producto, diseño, desarrollo, datos e inteligencia artificial.

No define tablas de base de datos ni detalles de implementación.

El modelo de dominio debe mantenerse estable aunque cambie la tecnología utilizada para construir PlayOS.

---

# 1. Principio central del dominio

El centro del dominio es el **Jugador**.

PlayOS no está construido alrededor de partidos, eventos o canchas.

Está construido alrededor de las personas y de su actividad deportiva a lo largo del tiempo.

La relación fundamental es:

```text
Jugador
   ↓
Actividad deportiva
   ↓
Participación
   ↓
Historial deportivo
   ↓
Identidad deportiva
   ↓
Reputación
   ↓
Oportunidades
```

Los eventos, equipos, comunidades y clubes son estructuras que permiten que esa actividad ocurra.

---

# 2. Jugador

El **Jugador** es la entidad central del dominio.

Representa a una persona que participa en uno o más deportes dentro de PlayOS.

Un jugador tiene una única identidad dentro de la plataforma, aunque pueda asumir distintos roles.

Un jugador puede ser simultáneamente:

- jugador;
- organizador;
- miembro de uno o más equipos;
- miembro de una comunidad;
- integrante de un club.

Los roles no crean identidades diferentes.

La persona sigue siendo el mismo jugador.

---

# 3. Organizador como rol

**Organizador** no es una entidad independiente.

Es un rol que puede asumir cualquier jugador.

```text
Jugador
   └── puede asumir → Organizador
```

Un organizador puede crear y administrar eventos.

Puede:

- convocar jugadores;
- gestionar confirmaciones;
- administrar participantes;
- organizar equipos;
- registrar información del evento;
- cerrar la actividad.

Esto permite que cualquier jugador pueda pasar de participante a organizador sin crear una segunda identidad.

---

# 4. Equipo

Un **Equipo** representa un grupo de jugadores que participa conjuntamente de manera recurrente.

La relación es:

```text
Jugador ←→ Equipo
```

Un jugador puede pertenecer a uno o varios equipos.

Un equipo puede tener múltiples jugadores.

La pertenencia a un equipo puede cambiar con el tiempo, pero el equipo debe conservar su identidad e historial.

Un equipo no depende de un partido específico.

Puede existir antes, durante y después de los partidos en los que participa.

---

# 5. Club

Un **Club** representa una organización deportiva.

Puede contener:

```text
Club
 ├── Equipos
 ├── Jugadores
 └── Actividades
```

Un club puede administrar múltiples equipos y relacionarse con múltiples jugadores.

La pertenencia de un jugador a un club no implica necesariamente que pertenezca a un único equipo.

Un club puede evolucionar desde una organización informal hacia una institución deportiva formal.

---

# 6. Comunidad

Una **Comunidad** representa un conjunto de personas que interactúan recurrentemente alrededor de una actividad deportiva.

Puede estar formada por:

```text
Comunidad
 ├── Jugadores
 ├── Equipos
 ├── Organizadores
 └── Clubes
```

Una comunidad no necesariamente equivale a un equipo o club.

Un jugador puede participar de varias comunidades.

La comunidad es una estructura social del dominio y puede existir incluso cuando no existe una organización formal.

---

# 7. Evento

Un **Evento** representa una actividad deportiva organizada.

Es una abstracción superior que permite representar diferentes tipos de actividad.

Ejemplos:

- partido;
- entrenamiento;
- torneo;
- clínica;
- prueba;
- actividad recreativa.

Relación conceptual:

```text
Evento
 ├── tiene organizador/es
 ├── tiene participantes
 ├── ocurre en un momento
 ├── ocurre en un lugar
 └── pertenece a un contexto deportivo
```

Un evento puede existir sin que finalmente se produzca la actividad.

Por ejemplo, un partido puede ser creado y luego cancelado.

---

# 8. Partido

Un **Partido** es un tipo específico de Evento.

```text
Evento
   └── Partido
```

Todo partido es un evento.

No todo evento es un partido.

Un partido representa una actividad deportiva competitiva entre uno o más lados/equipos.

Puede tener:

- jugadores;
- equipos;
- resultado;
- estadísticas;
- asistencia;
- posiciones;
- incidencias.

---

# 9. Evento y partido no son equivalentes

Esta distinción es fundamental.

Un evento representa una **intención organizada de realizar una actividad**.

Un partido representa una **actividad deportiva competitiva concreta**.

La existencia de un evento no garantiza que el partido se haya disputado.

Por lo tanto:

```text
Evento creado
      ↓
Convocatoria
      ↓
Confirmaciones
      ↓
Actividad realizada
      ↓
Participaciones
      ↓
Datos deportivos
```

El sistema debe distinguir claramente entre:

- actividad planificada;
- actividad confirmada;
- actividad realizada.

Nunca debe asumir que una intención equivale a una actividad deportiva real.

---

# 10. Convocatoria

La **Convocatoria** conecta un evento con los jugadores invitados a participar.

```text
Evento
   ↓
Convocatoria
   ↓
Jugador
```

La convocatoria permite representar estados como:

- invitado;
- confirmado;
- rechazado;
- pendiente;
- lista de espera;
- reemplazado.

La convocatoria representa intención de participación.

No demuestra que el jugador haya participado efectivamente.

---

# 11. Participación

La **Participación** representa la relación entre un jugador y una actividad deportiva que efectivamente ocurrió.

```text
Jugador
   ↓
Participación
   ↓
Evento realizado
```

Es una de las relaciones más importantes del dominio.

La participación es la fuente principal para construir:

- historial;
- regularidad;
- experiencia;
- estadísticas;
- reputación;
- identidad deportiva.

---

# 12. Convocatoria ≠ Participación

Esta diferencia debe mantenerse siempre.

```text
Convocatoria
= intención de participar

Participación
= participación efectiva
```

Un jugador puede:

```text
ser convocado
    ↓
confirmar
    ↓
no participar
```

Por lo tanto, una confirmación nunca debe convertirse automáticamente en participación.

Esta distinción es fundamental para la calidad de los datos.

---

# 13. Asistencia

La **Asistencia** representa la confirmación de que un jugador efectivamente estuvo presente en una actividad.

Conceptualmente:

```text
Participación
   └── puede contener → Asistencia
```

La asistencia es una señal fundamental para medir:

- compromiso;
- regularidad;
- confiabilidad;
- frecuencia deportiva.

La asistencia debe diferenciarse de la confirmación previa.

```text
Confirmación = intención

Asistencia = presencia

Participación = actividad deportiva efectivamente registrada
```

Cuando el dominio o la implementación requieran simplificación, estas relaciones pueden representarse de manera diferente, pero el significado conceptual debe mantenerse.

---

# 14. Identidad deportiva

La **Identidad deportiva** es la representación longitudinal de la trayectoria deportiva de un jugador.

Se construye a partir de la actividad acumulada.

```text
Jugador
   ↓
Participaciones
   ↓
Historial
   ↓
Identidad deportiva
```

Puede incluir:

- deportes practicados;
- posiciones;
- equipos;
- clubes;
- historial;
- regularidad;
- experiencia;
- evolución;
- estadísticas;
- reputación.

La identidad deportiva no es una ficha estática.

Es una representación que evoluciona con el tiempo.

---

# 15. Reputación

La **Reputación** representa el nivel de confianza construido por un jugador dentro del ecosistema.

Se deriva principalmente de comportamientos observables.

Ejemplos:

- asistir regularmente;
- cumplir compromisos;
- participar de forma sostenida;
- mantener relaciones deportivas;
- generar actividad confiable.

Conceptualmente:

```text
Actividad
   ↓
Historial
   ↓
Señales de comportamiento
   ↓
Reputación
```

La reputación no debe reducirse necesariamente a un único número.

Puede estar compuesta por múltiples señales.

---

# 16. Estadísticas

Las **Estadísticas** representan información cuantificable derivada de la actividad deportiva.

Pueden incluir:

- partidos jugados;
- partidos asistidos;
- frecuencia;
- goles;
- resultados;
- posición;
- rendimiento;
- evolución.

Las estadísticas deben interpretarse dentro de su contexto.

Un número aislado no necesariamente representa el valor deportivo de un jugador.

---

# 17. Contexto deportivo

Los datos deportivos solo tienen valor cuando se interpretan dentro de su contexto.

El contexto puede incluir:

- deporte;
- modalidad;
- posición;
- nivel;
- comunidad;
- equipo;
- tipo de evento;
- frecuencia;
- período temporal.

Por esta razón:

> **PlayOS debe priorizar datos longitudinales y contextualizados por encima de métricas aisladas.**

---

# 18. Actividad deportiva

La **Actividad deportiva** representa cualquier acción relacionada con la práctica u organización de un deporte.

Puede incluir:

- jugar;
- entrenar;
- organizar;
- convocar;
- confirmar;
- participar;
- competir;
- crear un equipo;
- formar parte de una comunidad.

La actividad es la fuente primaria de valor del ecosistema.

---

# 19. Oportunidad

Una **Oportunidad** es una posibilidad de desarrollo, conexión o crecimiento que surge a partir de la información y las relaciones existentes en PlayOS.

Ejemplos:

- encontrar un equipo;
- descubrir un jugador;
- ser convocado;
- acceder a un club;
- participar de una competencia;
- recibir una oportunidad de scouting.

La oportunidad aparece como consecuencia del ecosistema.

```text
Actividad
   ↓
Datos
   ↓
Identidad
   ↓
Confianza
   ↓
Descubrimiento
   ↓
Oportunidad
```

---

# 20. Scouting

El **Scouting** es el proceso mediante el cual una organización identifica jugadores que podrían ser relevantes para una determinada oportunidad deportiva.

No debe depender únicamente de estadísticas de rendimiento.

Puede considerar:

- historial;
- regularidad;
- participación;
- posición;
- contexto;
- evolución;
- nivel;
- reputación.

El scouting es una capacidad futura del ecosistema, no el objetivo inicial del producto.

---

# 21. Relación entre las entidades

El modelo conceptual simplificado es:

```text
                         ┌──────────────┐
                         │    CLUB      │
                         └──────┬───────┘
                                │
                              agrupa
                                │
                         ┌──────▼───────┐
                         │    EQUIPO    │
                         └──────┬───────┘
                                │
                             integra
                                │
                         ┌──────▼───────┐
                         │   JUGADOR    │
                         └──────┬───────┘
                                │
                         participa en
                                │
                         ┌──────▼───────┐
                         │    EVENTO    │
                         └──────┬───────┘
                                │
                        puede ser un
                                │
                         ┌──────▼───────┐
                         │   PARTIDO    │
                         └──────┬───────┘
                                │
                          genera datos
                                │
                         ┌──────▼───────┐
                         │ PARTICIPACIÓN│
                         └──────┬───────┘
                                │
                          contribuye a
                                │
              ┌─────────────────┼─────────────────┐
              │                 │                 │
       ┌──────▼───────┐ ┌──────▼───────┐ ┌──────▼───────┐
       │   HISTORIAL  │ │ ESTADÍSTICAS │ │  REPUTACIÓN  │
       └──────┬───────┘ └──────────────┘ └──────┬───────┘
              │                                  │
              └────────────────┬─────────────────┘
                               │
                         construyen
                               │
                      ┌────────▼────────┐
                      │     IDENTIDAD   │
                      │    DEPORTIVA    │
                      └────────┬────────┘
                               │
                         habilita
                               │
                      ┌────────▼────────┐
                      │  OPORTUNIDADES  │
                      └─────────────────┘
```

---

# 22. Relaciones fundamentales

Las relaciones más importantes del dominio son:

```text
Jugador ↔ Equipo
Jugador ↔ Comunidad
Jugador ↔ Club
Jugador → Evento
Jugador → Participación
Organizador → Evento
Evento → Convocatoria
Evento → Participación
Evento → Partido
Club → Equipo
Participación → Historial
Participación → Estadísticas
Historial → Identidad deportiva
Actividad → Reputación
Identidad deportiva → Oportunidades
```

Estas relaciones representan el modelo conceptual y no necesariamente deben traducirse uno a uno en tablas o relaciones técnicas.

---

# 23. Flujo principal del dominio

El flujo fundamental de PlayOS es:

```text
Persona
   ↓
Jugador
   ↓
Se integra a una comunidad
   ↓
Participa en actividades
   ↓
Genera participaciones
   ↓
Construye historial
   ↓
Construye identidad deportiva
   ↓
Genera reputación
   ↓
Obtiene nuevas oportunidades
   ↓
Vuelve a participar
   ↓
El ecosistema se fortalece
```

Este ciclo es uno de los fundamentos del producto.

---

# 24. El ciclo de valor

El modelo de PlayOS debe producir un círculo virtuoso:

```text
Más actividad
      ↓
Más datos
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

Al mismo tiempo:

```text
Más jugadores
      ↓
Más comunidades
      ↓
Más eventos
      ↓
Más actividad
      ↓
Más datos
      ↓
Mayor valor del ecosistema
      ↓
Más jugadores
```

Estos dos ciclos deben reforzarse mutuamente.

---

# 25. Principios de modelado del dominio

Cuando una decisión de diseño o desarrollo afecte al modelo de dominio, deben respetarse estas reglas.

## La persona tiene identidad única

Un jugador puede tener múltiples roles, equipos o comunidades, pero sigue siendo una única persona dentro de PlayOS.

## La actividad es temporal

La pertenencia, participación, reputación y estadísticas evolucionan con el tiempo.

No deben modelarse como hechos estáticos cuando el historial sea relevante.

## La intención no equivale a realidad

Una invitación o confirmación representa intención.

Una participación representa actividad real.

No deben confundirse.

## Los eventos no son el centro

Los eventos son mecanismos para generar actividad.

El valor final se acumula sobre las personas y sus relaciones.

## Los datos necesitan contexto

Una estadística sin deporte, período, nivel, posición u otro contexto relevante puede resultar engañosa.

## La identidad se construye longitudinalmente

Una única actividad no define a un jugador.

El valor surge de la acumulación de señales a través del tiempo.

---

# 26. Regla fundamental del dominio

La regla más importante del modelo de PlayOS es:

> **El partido es una instancia de actividad. La identidad deportiva es el activo que permanece.**

Los eventos pueden terminar.

Los equipos pueden cambiar.

Las comunidades pueden evolucionar.

Los clubes pueden desaparecer.

La identidad deportiva del jugador debe permanecer y acumular su historia.

---

# 27. Relación con otros documentos

Este documento define las relaciones conceptuales del dominio.

Para evitar duplicación:

- `vision.md` define **por qué existe PlayOS**.
- `principles.md` define **cómo toma decisiones PlayOS**.
- `product.md` define **cómo funciona el producto**.
- `glossary.md` define **qué significa cada término**.
- `domain-model.md` define **cómo se relacionan esos términos**.
- `database/schema.md` definirá **cómo se representan técnicamente esos conceptos**.
- `architecture/*.md` definirá **cómo se implementa el sistema**.

Cuando exista una contradicción entre una implementación técnica y este modelo conceptual, debe revisarse primero si la implementación está representando correctamente el dominio antes de modificar el modelo de dominio.
