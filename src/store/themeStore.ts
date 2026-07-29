import { create } from 'zustand'

export type ThemePreference = 'claro' | 'oscuro' | 'sistema'

const STORAGE_KEY = 'playos.tema'

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function readStoredPreference(): ThemePreference {
  if (typeof localStorage === 'undefined') return 'sistema'
  const raw = localStorage.getItem(STORAGE_KEY)
  return raw === 'claro' || raw === 'oscuro' ? raw : 'sistema'
}

// Escribe la clase que leen los tokens de index.css. Es la misma lógica que
// corre el script inline de index.html antes del primer paint; acá se repite
// para los cambios en caliente.
function applyPreference(pref: ThemePreference) {
  if (typeof document === 'undefined') return
  const dark = pref === 'oscuro' || (pref === 'sistema' && systemPrefersDark())
  document.documentElement.classList.toggle('dark', dark)
}

interface ThemeState {
  preference: ThemePreference
  setPreference: (pref: ThemePreference) => void
  /** Escucha los cambios del sistema mientras la preferencia sea 'sistema'. */
  init: () => () => void
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: readStoredPreference(),

  setPreference: (preference) => {
    localStorage.setItem(STORAGE_KEY, preference)
    applyPreference(preference)
    set({ preference })
  },

  init: () => {
    applyPreference(get().preference)
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (get().preference === 'sistema') applyPreference('sistema')
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  },
}))
