/**
 * Los pendientes que el usuario sacó de la campana.
 *
 * Las ALERTAS de "Te esperan" no existen como fila: se derivan del estado real
 * cada vez (D-032, ver usePendingActions). Por eso el descarte no puede ir a la
 * tabla de avisos y va acá, igual que `pwaInstallDismissed` o `veedor_name`.
 *
 * Es POR DISPOSITIVO a propósito. Descartar un pendiente no cambia nada del
 * mundo —el partido sigue sin cerrarse, la votación sigue abierta—, así que no
 * es un dato que merezca viajar a la base ni sincronizarse entre teléfonos: es
 * "ya lo vi, no me lo muestres más acá".
 *
 * Solo se puede descartar lo vencido (ver isDismissablePending). Guardar el
 * descarte de un pendiente vivo sería guardar un pendiente resuelto a mano, que
 * es exactamente lo que D-032 evita.
 */

const KEY = 'playos:dismissedPending'

/** Después de esto se olvida: la alerta que lo motivó ya no existe. */
const TTL_DAYS = 60

type Store = Record<string, string>

function storageKey(userId: string): string {
  return `${KEY}:${userId}`
}

/** Lo descartado que sigue vigente. Poda lo vencido al pasar. */
export function readDismissed(userId: string | null): Set<string> {
  if (!userId || typeof localStorage === 'undefined') return new Set()

  let store: Store
  try {
    store = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '{}') as Store
  } catch {
    return new Set()
  }
  if (!store || typeof store !== 'object') return new Set()

  const floor = Date.now() - TTL_DAYS * 86_400_000
  const alive: Store = {}
  for (const [id, at] of Object.entries(store)) {
    if (new Date(at).getTime() > floor) alive[id] = at
  }
  if (Object.keys(alive).length !== Object.keys(store).length) {
    localStorage.setItem(storageKey(userId), JSON.stringify(alive))
  }
  return new Set(Object.keys(alive))
}

export function addDismissed(userId: string | null, id: string): void {
  if (!userId || typeof localStorage === 'undefined') return
  let store: Store
  try {
    store = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '{}') as Store
  } catch {
    store = {}
  }
  store[id] = new Date().toISOString()
  localStorage.setItem(storageKey(userId), JSON.stringify(store))
}
