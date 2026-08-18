import { useState } from 'react'
import { Bell } from 'lucide-react'
import { useNotifications } from '@/hooks/useNotifications'
import { usePendingActions } from '@/hooks/usePendingActions'
import { NotificationPanel } from '@/components/notifications/NotificationPanel'

/**
 * La campana, con sus dos consultas adentro.
 *
 * Es un componente propio y no parte de AppBar a propósito: la barra se monta
 * en todas las pantallas, incluidas las de detalle donde la campana no se
 * muestra. Si los hooks vivieran en la barra, cada partido que abrís dispararía
 * las consultas de los avisos sin que nadie las mire.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const { items, unread, loading, markAllRead, dismiss } = useNotifications()
  const { actions, dismiss: dismissPending } = usePendingActions()
  // El punto junta las dos cosas: lo que te espera y lo que todavía no leíste.
  const badge = unread + actions.length

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label={badge > 0 ? `Alertas: ${badge} sin ver` : 'Alertas'}
        className="relative p-1.5 text-fg-muted hover:text-fg transition-colors"
      >
        <Bell size={19} strokeWidth={1.8} />
        {badge > 0 && (
          <span className="tabular absolute top-0 right-0 min-w-4 h-4 px-1 rounded-full bg-attention text-white text-[10px] font-bold leading-4 text-center">
            {badge > 9 ? '9+' : badge}
          </span>
        )}
      </button>

      <NotificationPanel
        open={open}
        onClose={() => setOpen(false)}
        items={items}
        actions={actions}
        loading={loading}
        markAllRead={markAllRead}
        onDismiss={dismiss}
        onDismissPending={dismissPending}
      />
    </>
  )
}
