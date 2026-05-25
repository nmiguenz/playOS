# Flujos Críticos de Usuario

Status: Complete

# Etapa 1 : De “quiero jugar” a “el partido se jugó y quedó registrado”

## 🎯 Objetivo del flujo crítico

Garantizar que:

1. Un partido **se cree**
2. Los jugadores **se confirmen**
3. El partido **se juegue**
4. El partido **quede registrado**
5. El jugador **quiera volver**

Todo el sistema existe para que este flujo ocurra sin fricción.

---

## 👤 Usuario Norte

**Organizador recurrente de partidos amateurs**

- Hoy usa WhatsApp
- Organiza siempre con el mismo grupo
- Sufre ausencias, desorden y cancelaciones
- Quiere previsibilidad, no una red social

---

## 🧭 Flujo crítico principal (end-to-end)

---

### 1️⃣ Entrada al sistema

**Trigger real:**

“Tenemos que armar el partido de esta semana”

**Acción:**

- Usuario entra a la app
- Login / Register

**Resultado esperado:**

- Usuario autenticado
- Identidad deportiva activa

👉 Sin identidad, no hay flujo.

---

### 2️⃣ Creación o selección de evento

**Escenarios:**

- Evento nuevo
- Evento recurrente ya existente

**Acciones posibles:**

- Crear evento:
    - nombre
    - deporte
    - día / frecuencia
    - lugar
- O seleccionar evento existente

**Resultado esperado:**

- Evento definido como contenedor organizativo

👉 El evento representa al grupo real.

---

### 3️⃣ Creación del partido

**Acción:**

- Crear partido asociado al evento
- Definir:
    - fecha y hora
    - cantidad de jugadores
    - lugar (si aplica)

**Resultado esperado:**

- Partido en estado **programado**
- Sistema listo para convocar

---

### 4️⃣ Convocatoria de jugadores

**Acción del sistema:**

- Invitar automáticamente a jugadores habituales del evento

**Acción del usuario:**

- Agregar invitados ocasionales si hace falta

**Acción del jugador:**

- Confirmar asistencia
- Rechazar asistencia

**Resultado esperado:**

- Lista clara de confirmados
- Cupos visibles
- Reducción de incertidumbre

👉 Este es el punto donde hoy falla WhatsApp.

---

### 5️⃣ Cierre del partido (pre-juego)

**Condición:**

- Se alcanza la cantidad necesaria de jugadores

**Acción:**

- Partido se cierra automáticamente o manualmente

**Resultado esperado:**

- Partido confirmado
- Menos riesgo de cancelación

---

### 6️⃣ Armado de equipos

**Acción:**

- Visualizar jugadores confirmados
- Armar equipos:
    - aleatorio
    - o manual simple

**Resultado esperado:**

- Equipos definidos
- Partido listo para jugarse

---

### 7️⃣ Partido en curso

**Trigger:**

- Hora del partido o acción manual del organizador

**Acciones:**

- Partido pasa a estado **en curso**
- Se inicia contador de tiempo
- Vista en vivo:
    - equipos
    - tiempo transcurrido
    - resultado

**Acciones posibles:**

- Sumar goles (+ / -)
- Actualizar resultado en tiempo real

**Resultado esperado:**

- Partido reflejado como evento real
- Registro vivo del juego

---

### 8️⃣ Cierre del partido

**Acción:**

- Partido pasa a estado **finalizado**

**Resultado esperado:**

- Partido existe como registro histórico
- Datos listos para capturar

---

### 9️⃣ Post-partido (1 minuto)

**Acción del sistema:**

- Enviar notificación / mail post-partido

**Acción del jugador (opcional):**

- Calificar jugadores (1–5)
- Confirmar resultado
- Cargar goles (si no se cargaron)

**Reglas:**

- Organizador propone
- 1–2 validaciones pasivas confirman
- Si nadie responde, no bloquea nada

**Resultado esperado:**

- Señales mínimas de rendimiento capturadas
- Sin fricción ni conflictos

---

### 🔁 10️⃣ Retorno del usuario

**Motivadores de retorno:**

- Ver historial
- Ver métricas simples
- Confirmar próximo partido
- Mantener regularidad

**Resultado esperado:**

- Hábito semanal
- Partido siguiente más fácil de organizar

---

## 📌 Flujo resumido (one-liner)

> Login → Evento → Partido → Convocatoria → Confirmaciones → Equipos → Partido → Registro → Retorno
> 

---

## 🚫 Lo que NO forma parte del flujo crítico

- Chat
- Social
- Rankings
- IA
- Scouting
- Pagos
- Comparaciones públicas

Si no ayuda a este flujo, no existe.

---

## 🧠 Principio rector del flujo

> El éxito no es engagement.
> 
> 
> El éxito es que **el partido se juegue y quede registrado**.
> 

---

### ✅ Señal de flujo sano

- El organizador tarda menos tiempo que antes
- Los jugadores confirman más
- El grupo vuelve a usar el sistema la semana siguiente

# Etapa 1: Flujo crítico desacoplado

Estos flujos definen **dónde vive el valor real del MVP**.

No describen pantallas, describen **momentos clave**.

---

## ⚽ Flujo 1 — Organización del partido

*(flujo principal)*

### Objetivo

Evitar que el partido amateur se caiga por desorganización.

### Pasos

- El organizador entra a la app
- Crea o selecciona un **evento** (único o recurrente)
- Crea el **partido**
- Invita jugadores habituales
- Los jugadores confirman o rechazan
- Se visualizan cupos disponibles
- El partido se completa y se cierra

### Éxito del flujo

- El partido existe
- El partido se completa
- Se reduce la incertidumbre
- El partido se juega

---

## ⚽ Flujo 2 — Partido en curso

*(flujo de registro vivo)*

### Objetivo

Reflejar que el partido está ocurriendo y empezar a capturar realidad.

### Pasos

- El partido pasa a estado **“en curso”**
- Se inicia el contador de tiempo
- Vista en vivo:
    - equipos enfrentados
    - tiempo transcurrido
    - resultado
- Se pueden sumar goles (+ / –)
- El resultado se actualiza en tiempo real

### Éxito del flujo

- El partido queda registrado como evento real
- El sistema empieza a generar historial confiable

---

## ⚽ Flujo 3 — Post-partido: captura mínima de datos

*(flujo silencioso pero estratégico)*

### Objetivo

Capturar señales sin fricción ni conflicto.

### Pasos

- El partido pasa a estado **“finalizado”**
- El sistema envía notificación o mail:

> “¿Jugaste el partido? Te lleva menos de 1 minuto”
> 
- El usuario puede:
    - ⭐ Calificar jugadores (1–5) → opcional
    - 🏆 Confirmar resultado → simple
    - ⚽ Cargar goles → opcional
- El sistema valida:
    - resultado por confirmaciones pasivas
- Se guardan los datos

### Éxito del flujo

- El usuario no se cansa
- No hay discusión
- Los datos se almacenan

---

## 📊 Flujo 4 — Jugador consulta su progreso

*(retención)*

### Objetivo

Hacer que el jugador quiera volver.

### Pasos

- El jugador entra a su perfil
- Ve:
    - partidos jugados
    - asistencia
    - badges funcionales
    - actividad reciente
- Entiende su continuidad

### Éxito del flujo

- El jugador mira su historial
- El producto tiene sentido para él
- Se refuerza el hábito semanal

---

## 🚨 Flujo 5 — Partido que no se completa

*(flujo de excepción)*

### Objetivo

Reducir cancelaciones silenciosas.

### Pasos

- El partido no alcanza el mínimo de jugadores
- El organizador ve alertas:
    - “faltan X jugadores”
- Puede:
    - invitar más jugadores
    - reabrir cupos
- Si se cancela:
    - el partido se marca como cancelado
    - impacta métricas del grupo y del organizador

### Éxito del flujo

- La cancelación no es caótica
- El sistema aprende
- El organizador tiene visibilidad real

---

## 🧭 Regla transversal de todos los flujos

> Si un flujo no:
> 
> - ayuda a que el partido se juegue
> - o refuerza el hábito
> 
> **no es crítico en Etapa 1**.
> 

---

---