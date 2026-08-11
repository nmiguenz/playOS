import { Bell, BellOff } from 'lucide-react'
import { usePush } from '@/hooks/usePush'

/**
 * La fila para activar los avisos en este teléfono.
 *
 * Va arriba de todo en la campana, que es donde el usuario ya está pensando en
 * notificaciones, y desaparece cuando ya están andando.
 *
 * El pedido de permiso sale de este toque y no del montaje: los navegadores
 * bloquean el `requestPermission()` que se dispara solo al cargar.
 */
export function PushPrompt() {
  const { state, busy, enable, disable } = usePush()

  if (state === 'unsupported') return null

  if (state === 'blocked') {
    return (
      <div className="flex items-start gap-2.5 rounded-card border border-border bg-surface px-3.5 py-3">
        <BellOff size={16} className="text-fg-muted shrink-0 mt-0.5" />
        <p className="text-xs text-fg-muted leading-relaxed">
          Bloqueaste los avisos en este navegador. Para volver a activarlos hay que
          permitirlos desde la configuración del sitio.
        </p>
      </div>
    )
  }

  if (state === 'on') {
    return (
      <button
        onClick={disable}
        disabled={busy}
        className="w-full flex items-center gap-2.5 rounded-card border border-border bg-surface px-3.5 py-2.5 text-left hover:border-fg-muted/40 transition-colors disabled:opacity-50"
      >
        <Bell size={15} className="text-accent shrink-0" />
        <span className="text-xs text-fg-muted flex-1">Los avisos llegan a este teléfono</span>
        <span className="text-2xs font-semibold text-fg-muted">Apagar</span>
      </button>
    )
  }

  return (
    <button
      onClick={enable}
      disabled={busy}
      className="w-full flex items-start gap-2.5 rounded-card border border-accent/30 bg-accent/8 px-3.5 py-3 text-left hover:border-accent/50 transition-colors disabled:opacity-50"
    >
      <Bell size={16} className="text-accent shrink-0 mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">
          {busy ? 'Activando…' : 'Activá los avisos en este teléfono'}
        </span>
        <span className="block text-2xs text-fg-muted mt-0.5 leading-relaxed">
          Para enterarte del partido sin tener que abrir la app. En iPhone hace falta
          tener PlayOS instalado en la pantalla de inicio.
        </span>
      </span>
    </button>
  )
}
