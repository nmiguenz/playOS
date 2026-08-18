import { Fragment, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, ChevronRight } from 'lucide-react'
import { Drawer } from '@/components/ui/Drawer'
import { SectionLabel, Skeleton } from '@/components/ui/Card'
import { SwipeToDismiss } from '@/components/ui/SwipeToDismiss'
import { PushPrompt } from '@/components/notifications/PushPrompt'
import { notificationCopy, pendingCopy, timeAgo } from '@/utils/notificationCopy'
import type { NotificationItem } from '@/hooks/useNotifications'
import { isDismissablePending, type PendingAction } from '@/hooks/usePendingActions'

interface Props {
  open: boolean
  onClose: () => void
  items: NotificationItem[]
  actions: PendingAction[]
  loading: boolean
  markAllRead: () => void
  /** Saca avisos de la campana. Va la lista entera del grupo, no solo la cabeza. */
  onDismiss: (ids: string[]) => void
  /** Saca un pendiente vencido. Solo los que pasan isDismissablePending. */
  onDismissPending: (id: string) => void
}

/**
 * La campana: arriba lo que te espera, abajo lo que pasó.
 *
 * Son dos cosas distintas y por eso están separadas. Lo de arriba se deriva del
 * estado real y desaparece solo cuando lo resolvés; lo de abajo es historial.
 */
export function NotificationPanel({ open, onClose, items, actions, loading, markAllRead, onDismiss, onDismissPending }: Props) {
  const navigate = useNavigate()

  // Abrir la campana es haberlos visto. No hace falta tocar uno por uno.
  useEffect(() => { if (open) markAllRead() }, [open, markAllRead])

  // Un partido de 22 con seis novedades es la forma más rápida de que alguien
  // apague la campana: se muestra la más reciente de cada partido y las otras
  // quedan como una línea al pie.
  const grouped = useMemo(() => groupByTarget(items), [items])

  function go(href: string | null) {
    if (!href) return
    onClose()
    navigate(href)
  }

  return (
    <Drawer open={open} onClose={onClose} title="Alertas" icon={<Bell size={18} strokeWidth={1.8} />}>
      {/* Fuera del condicional a propósito: con la campana vacía es justo
          cuando un usuario nuevo querría activar los avisos. */}
      <div className="mb-4"><PushPrompt /></div>

      {loading && items.length === 0 && actions.length === 0 ? (
        <div className="space-y-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : actions.length === 0 && grouped.length === 0 ? (
        <p className="text-sm text-fg-muted leading-relaxed py-6 text-center">
          Acá te vamos a avisar cuando se abra un partido, cuando falte tu respuesta,
          cuando confirmen los equipos y cuando se libere un lugar si estás en espera.
        </p>
      ) : (
        <div className="space-y-5">
          {actions.length > 0 && (
            <section className="space-y-1.5">
              <SectionLabel>Te esperan · {actions.length}</SectionLabel>
              {actions.map(a => {
                const c = pendingCopy(a)
                const row = <Row dot title={c.title} detail={c.detail} onClick={() => go(c.href)} />
                // Los pendientes vivos no se pueden sacar: se derivan del
                // estado y volverían solos. Ver isDismissablePending.
                if (!isDismissablePending(a)) return <Fragment key={a.id}>{row}</Fragment>
                return (
                  <SwipeToDismiss key={a.id} label={c.title} onDismiss={() => onDismissPending(a.id)}>
                    {row}
                  </SwipeToDismiss>
                )
              })}
            </section>
          )}

          {grouped.length > 0 && (
            <section className="space-y-1.5">
              <SectionLabel>Novedades</SectionLabel>
              {grouped.map(g => {
                const c = notificationCopy(g.head.kind, g.head.data, g.head.ctx)
                return (
                  <SwipeToDismiss
                    key={g.head.id}
                    label={c.title}
                    // Se va el grupo entero: la fila colapsa varias novedades
                    // del mismo partido, y borrar solo la cabeza haría aparecer
                    // una vieja en su lugar.
                    onDismiss={() => onDismiss([g.head.id, ...g.rest.map(n => n.id)])}
                  >
                    <Row
                      title={c.title}
                      detail={c.detail}
                      aside={timeAgo(g.head.createdAt)}
                      more={g.rest.map(n => notificationCopy(n.kind, n.data, n.ctx).title)}
                      onClick={() => go(c.href)}
                    />
                  </SwipeToDismiss>
                )
              })}
            </section>
          )}
        </div>
      )}
    </Drawer>
  )
}

function Row({ title, detail, aside, more, dot, onClick }: {
  title: string
  detail: string | null
  aside?: string
  more?: string[]
  dot?: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded-card border border-border bg-surface px-3.5 py-3 flex items-start gap-2.5 hover:border-fg-muted/40 transition-colors"
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-attention shrink-0 mt-1.5" />}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{title}</span>
        {detail && (
          <span className="block text-xs text-fg-muted truncate first-letter:uppercase">{detail}</span>
        )}
        {more && more.length > 0 && (
          <span className="block text-2xs text-fg-muted mt-1 truncate">
            {more.length === 1 ? more[0] : `y ${more.length} novedades más`}
          </span>
        )}
      </span>
      {aside && <span className="tabular text-2xs text-fg-muted shrink-0 mt-0.5">{aside}</span>}
      <ChevronRight size={15} className="text-fg-muted shrink-0 mt-0.5" />
    </button>
  )
}

interface Group { head: NotificationItem; rest: NotificationItem[] }

/** Agrupa por partido (o evento). Los que no tienen ninguno van sueltos. */
function groupByTarget(items: NotificationItem[]): Group[] {
  const groups: Group[] = []
  const byKey = new Map<string, Group>()
  for (const n of items) {
    const key = n.matchId ?? n.eventId
    if (!key) { groups.push({ head: n, rest: [] }); continue }
    const g = byKey.get(key)
    // `items` viene del más nuevo al más viejo, así que el primero es la cabeza.
    if (g) g.rest.push(n)
    else {
      const fresh: Group = { head: n, rest: [] }
      byKey.set(key, fresh)
      groups.push(fresh)
    }
  }
  return groups
}
