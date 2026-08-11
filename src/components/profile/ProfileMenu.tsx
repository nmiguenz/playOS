import { Pencil, LogOut, Bell, BellOff, HelpCircle, Sun, Moon, Monitor } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Sheet } from '@/components/ui/Sheet'
import { usePush } from '@/hooks/usePush'
import { useThemeStore, type ThemePreference } from '@/store/themeStore'

const THEMES: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: 'claro', label: 'Claro', Icon: Sun },
  { value: 'oscuro', label: 'Oscuro', Icon: Moon },
  { value: 'sistema', label: 'Sistema', Icon: Monitor },
]

interface Props {
  open: boolean
  onClose: () => void
  onEditProfile: () => void
  onSignOut: () => void
}

export function ProfileMenu({ open, onClose, onEditProfile, onSignOut }: Props) {
  const navigate = useNavigate()
  const preference = useThemeStore(s => s.preference)
  const setPreference = useThemeStore(s => s.setPreference)

  const row = 'w-full flex items-center gap-3 px-3 py-3 text-sm text-fg hover:bg-surface-2 transition-colors text-left'

  return (
    <Sheet open={open} onClose={onClose} title="Más">
      <button
        onClick={() => { onClose(); onEditProfile() }}
        className="w-full rounded-card border border-border bg-surface p-4 flex flex-col items-center gap-2 hover:border-fg-muted/40 transition-colors"
      >
        <Pencil size={18} className="text-fg-muted" />
        <span className="text-sm font-medium text-fg">Editar perfil</span>
      </button>

      <div>
        <p className="text-2xs uppercase tracking-wider font-semibold text-fg-muted px-3 mb-2">Tema</p>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map(({ value, label, Icon }) => {
            const active = preference === value
            return (
              <button
                key={value}
                onClick={() => setPreference(value)}
                aria-pressed={active}
                className={`rounded-card border py-3 flex flex-col items-center gap-1.5 transition-colors ${
                  active
                    ? 'border-accent text-accent bg-accent/8'
                    : 'border-border text-fg-muted hover:text-fg'
                }`}
              >
                <Icon size={17} />
                <span className="text-2xs font-medium">{label}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="rounded-card border border-border overflow-hidden">
        <PushRow rowClass={row} />
        <button onClick={() => { onClose(); navigate('/') }} className={`${row} border-t border-border`}>
          <HelpCircle size={17} className="text-fg-muted shrink-0" />
          <span className="flex-1">Cómo funciona</span>
        </button>
        <button onClick={onSignOut} className={`${row} border-t border-border`}>
          <LogOut size={17} className="text-fg-muted shrink-0" />
          <span className="flex-1">Cerrar sesión</span>
        </button>
      </div>
    </Sheet>
  )
}

/**
 * Los avisos de este dispositivo, desde el menú.
 *
 * Es la segunda puerta: la principal está arriba de todo en la campana. Acá se
 * entra cuando ya se apagaron y hay que volver a prenderlos.
 */
function PushRow({ rowClass }: { rowClass: string }) {
  const { state, busy, enable, disable } = usePush()

  if (state === 'unsupported') {
    return (
      <div className={`${rowClass} pointer-events-none`}>
        <BellOff size={17} className="text-fg-muted shrink-0" />
        <span className="flex-1 text-fg-muted">Avisos en el teléfono</span>
        <span className="text-2xs text-fg-muted">No disponible acá</span>
      </div>
    )
  }

  if (state === 'blocked') {
    return (
      <div className={`${rowClass} pointer-events-none`}>
        <BellOff size={17} className="text-fg-muted shrink-0" />
        <span className="flex-1 text-fg-muted">Avisos en el teléfono</span>
        <span className="text-2xs text-fg-muted">Bloqueados</span>
      </div>
    )
  }

  const on = state === 'on'
  return (
    <button onClick={on ? disable : enable} disabled={busy} className={rowClass}>
      <Bell size={17} className={`shrink-0 ${on ? 'text-accent' : 'text-fg-muted'}`} />
      <span className="flex-1">Avisos en el teléfono</span>
      <span className={`text-2xs font-semibold ${on ? 'text-accent' : 'text-fg-muted'}`}>
        {busy ? '…' : on ? 'Activados' : 'Activar'}
      </span>
    </button>
  )
}
