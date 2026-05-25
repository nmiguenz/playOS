# MVP – Funcionalidades Clave

Status: Complete

# Etapa 1: Organización + retención + captura inicial de datos del deportista amateur

### 🎯 Objetivo del MVP

Validar que es posible:

1. **Evitar que los partidos amateurs se caigan**
2. **Reducir la fricción de la organización**
3. **Generar hábito semanal**
4. **Iniciar la identidad deportiva digital del jugador**
5. **Capturar señales mínimas de rendimiento sin fricción**

Todo lo que no contribuya a esto queda fuera.

---

### 👤 Usuario principal (Usuario Norte)

- Persona que organiza partidos amateurs de forma recurrente
- Coordina hoy por WhatsApp
- Sufre ausencias, desorden y cancelaciones
- Quiere previsibilidad y menos esfuerzo operativo

El resto de los jugadores son usuarios secundarios.

---

### 🧩 Problema específico que resolvemos

> Organizar un partido amateur implica demasiada fricción, genera cancelaciones y no deja ningún registro útil para el futuro.

---

## 🔐 Acceso e identidad (base del sistema)

- Login / Register obligatorio para jugadores
- Identidad persistente del usuario
- Username único (clave para invitaciones y organización)
- Sin identidad no hay:
  - historial
  - métricas
  - calificaciones
  - rol dentro del sistema

👉 La identidad es la base de todo el producto.

---

## 🛠️ Funcionalidades del MVP

---

### 1️⃣ Gestión de eventos y partidos (core absoluto)

### Evento

- Estructura organizativa base
- Puede ser:
  - evento único
  - evento recurrente (ej. “todos los martes 20 hs”)
- Define:
  - jugadores habituales
  - organizador/es

### Partido

- Instancia concreta del evento
- Tiene:
  - fecha y hora
  - lugar
  - cantidad de jugadores
  - estado:
    - programado
    - en curso
    - finalizado
    - cancelado

Funciones clave:

- Crear evento y partidos
- Invitar jugadores al evento
- Confirmar / rechazar asistencia al partido
- Visualizar cupos disponibles
- Prioridad de confirmación para jugadores habituales
- Cerrar partido cuando se completa

👉 **Objetivo:** que el partido exista y se juegue.

---

### 2️⃣ Incorporación de jugadores (anti-caos)

- Los jugadores se agregan **al evento**, no al partido
- Formas de incorporación:
  - búsqueda por username
  - invitación por link
- El evento mantiene:
  - lista estable de jugadores habituales
  - invitados ocasionales
- Los jugadores habituales:
  - reciben invitación primero
  - tienen prioridad de confirmación

👉 Replica el comportamiento real de los grupos deportivos.

---

### 3️⃣ Completar equipos (mínimo viable)

- Visualizar lista de jugadores confirmados
- Armar equipos de forma:
  - aleatoria
  - manual simple

❌ Sin tácticas

❌ Sin simulaciones

❌ Sin IA

---

### 4️⃣ Perfil básico del jugador

_(Identidad deportiva inicial)_

Cada jugador tiene automáticamente:

- Nombre
- Foto (opcional)
- Posición principal (opcional)
- Rol visible:
  - organizador
  - jugador
- Historial básico:
  - partidos jugados
  - partidos confirmados
  - partidos cancelados

👉 Esto construye **existencia deportiva digital**.

---

### 5️⃣ Gamificación mínima viable

_(Retención basada en realidad)_

Sin ficción ni competencia artificial:

- Contador de partidos jugados
- Ratio asistencia / invitaciones
- Línea de tiempo simple:
  - “Jugaste X partidos este mes”
- Badges funcionales:
  - “Jugador regular”
  - “Siempre presente”
  - “Organizador”

❌ Sin rankings globales

❌ Sin likes

❌ Sin comparaciones públicas

👉 El foco es **progreso personal y recurrencia**.

---

### 6️⃣ Partido en curso (mínimo viable)

- Estado del partido:
  - programado
  - en curso
  - finalizado
- Inicio:
  - automático por horario
  - o manual por organizador
- Vista en vivo (solo lectura para terceros):
  - equipos enfrentados
  - tiempo transcurrido
  - resultado en vivo
- Botones simples:
  - - gol Equipo A
  - - gol Equipo B
- Cada gol:
  - actualiza el resultado
  - queda registrado

❌ Sin estadísticas avanzadas

❌ Sin eventos complejos

❌ Sin moderación

---

### 7️⃣ Post-partido: captura mínima de datos

_(Semilla para IA futura)_

Al finalizar el partido, el sistema envía notificación o mail:

> “¿Jugaste el partido de hoy? Te lleva menos de 1 minuto.”

Se permite cargar:

- ⭐ **Calificación opcional de jugadores**
  - escala simple: 1 a 5
  - anónima
  - no pública
- 🏆 **Resultado del partido**
  - ganador / empate
  - o resultado numérico (opcional)
- ⚽ **Goles** (opcional)

Reglas:

- el organizador propone el resultado
- 1–2 confirmaciones pasivas lo validan
- si no hay conflicto, se guarda

👉 No bloquea el uso

👉 No genera discusiones

👉 Si no se carga, no pasa nada

---

## 📊 Datos que capturamos desde el día 1

- Frecuencia de juego
- Regularidad
- Rol del usuario
- Cancelaciones vs partidos jugados
- Calificaciones agregadas
- Resultados
- Eventos activos

👉 Esto es la **semilla del sistema de datos**.

---

## 🚫 Lo que NO entra en el MVP (explícito)

- Chat o mensajería
- Feed social
- Likes, comentarios, seguidores
- Rankings públicos
- Métricas físicas avanzadas
- Wearables
- IA aplicada
- Scouting
- Pagos
- Marketplace
- Matchmaking abierto
- Multideporte (más allá del diseño)

Decir **NO** es parte del producto.

---

## ✅ Definición de éxito del MVP

El MVP es exitoso si:

- Los grupos siguen usando WhatsApp para comunicarse
- Pero los partidos **se crean y gestionan dentro de la plataforma**
- Los partidos **se juegan más veces de las que se cancelan**
- Los jugadores vuelven a consultar su historial o métricas básicas

Si esto ocurre, **el MVP cumple su objetivo**.

---

## 🧭 Regla final de decisión

> Si una funcionalidad no ayuda a:
>
> - que el partido se juegue
> - o que el jugador vuelva
>   **no entra en el MVP**.

---

### 📌 Nota estratégica

Este MVP **no busca optimizar rendimiento**.

Busca **ordenar, retener y capturar señales reales**.
