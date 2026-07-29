import { Pencil, LogOut, Bell, HelpCircle, Sun, Moon, Monitor } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Sheet } from '@/components/ui/Sheet'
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
        <div className={`${row} pointer-events-none`}>
          <Bell size={17} className="text-fg-muted shrink-0" />
          <span className="flex-1">Notificaciones</span>
          <span className="text-2xs text-fg-muted">Próximamente</span>
        </div>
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
