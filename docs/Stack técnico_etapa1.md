# Stack técnico

Status: Complete

# ST (MVP) - Etapa 1

Este stack está pensado para **arrancar rápido**, **sin costo o mínimo**, pero **sin hipotecar el futuro**.

Es el mismo enfoque que usan productos que luego escalan a nivel global (Instagram, Sofascore, etc.).

---

## 🖥️ Frontend

### **React + TypeScript (PWA)**

**Por qué se elige**

- Estándar de la industria.
- Ecosistema enorme y probado.
- TypeScript reduce errores desde el día 1.
- PWA permite:
  - usar web + mobile sin apps nativas
  - notificaciones
  - offline parcial

**Qué resuelve en Etapa 1**

- Desarrollo rápido
- Un solo código para todos los usuarios
- Experiencia fluida tipo app

**Escalabilidad futura**

- Se puede:
  - migrar a React Native
  - mantener PWA + app nativa
- El conocimiento y código se reutiliza

---

## 🧠 Backend

### **Supabase (Auth + API + Realtime)**

**Por qué se elige**

- Backend-as-a-Service serio
- Reduce muchísimo el time-to-market
- Incluye:
  - autenticación
  - API REST automática
  - realtime
  - seguridad por filas (RLS)

**Qué resuelve en Etapa 1**

- Login y usuarios sin esfuerzo
- CRUD completo sin escribir backend
- Escala bien para MVP y primeros usuarios

**Escalabilidad futura**

- Se puede:
  - mantener Supabase como DB
  - desacoplar backend propio
  - migrar gradualmente sin reescribir todo

👉 **No es un callejón sin salida**

---

## 🗄️ Base de datos

### **PostgreSQL**

**Por qué se elige**

- Base relacional más usada en productos grandes
- Excelente para:
  - datos consistentes
  - métricas
  - agregaciones
- Ideal para modelo de partidos, jugadores, stats

**Qué resuelve en Etapa 1**

- Datos confiables
- Consultas claras
- Fácil de entender y mantener

**Escalabilidad futura**

- Sharding
- Réplicas
- Data warehouse
- Compatibilidad total con stacks enterprise

---

## ⏱️ Jobs / lógica asincrónica

### **Supabase Functions (Etapa 1)**

**Por qué se elige**

- Serverless
- Sin infraestructura propia
- Ideal para lógica puntual

**Usos típicos**

- Cerrar partidos
- Enviar notificaciones
- Actualizar stats
- Validaciones post-partido

**Escalabilidad futura**

- Migrar a:
  - workers dedicados
  - colas (Kafka, SQS, etc.)
- Sin romper flujos existentes

---

## 🧩 Backend futuro

### **Python + FastAPI**

**Por qué está pensado desde ahora**

- Excelente para:
  - lógica compleja
  - ML / ranking
  - algoritmos de performance
- FastAPI es:
  - rápido
  - tipado
  - estándar moderno

**Cuándo se incorpora**

- Cuando:
  - el producto crece
  - hay lógica pesada
  - Supabase deja de ser suficiente

👉 Se integra **sin tirar nada** de lo actual.

---

## 📊 Analítica

### **Tracking simple desde el día 1**

**Por qué**

- No se construye producto sin feedback real
- Medir desde temprano evita decisiones a ciegas

**Qué medir en Etapa 1**

- partidos creados
- partidos finalizados
- usuarios activos
- flujos incompletos

**Escalabilidad futura**

- Integrar herramientas enterprise
- Dashboards propios
- Data pipelines

---

## 🧠 Reglas de oro del stack (Etapa 1)

- ❌ No optimizar antes de validar
- ✅ Priorizar velocidad y aprendizaje
- ✅ Usar tecnología estándar
- ✅ Todo debe poder escalar o migrar
- ❌ No pagar infraestructura antes de tiempo

---

## 🎯 Filosofía general

> Arrancar como startup, pensar como empresa global.

Este stack permite:

- lanzar rápido
- aprender barato
- escalar sin trauma

---

# 🧱 Stack resumido (copy mental)

```
Frontend: React + TypeScript (PWA)
Backend: Supabase (Postgres + Auth + API)
Database: PostgreSQL
Async / Jobs: Supabase Functions (Etapa 1)
Future Backend: Python + FastAPI
Analytics: simple desde el día 1

```
