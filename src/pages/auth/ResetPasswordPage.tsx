import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 focus:bg-white/8 transition-all text-sm'

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [hasSession, setHasSession] = useState<boolean | null>(null)
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    // The email link may arrive with an error in the hash (expired/invalid).
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    if (hashParams.get('error')) { setHasSession(false); return }

    // Otherwise Supabase establishes a recovery session from the link automatically.
    supabase.auth.getSession().then(({ data }) => setHasSession(!!data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) setHasSession(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 6) { setError('Mínimo 6 caracteres'); return }
    setSaving(true)
    setError(null)
    try {
      // The recovery session must be active to change the password
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        setHasSession(false)
        setError('La sesión de recuperación expiró. Pedí un enlace nuevo.')
        return
      }
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        const m = error.message.toLowerCase()
        if (m.includes('different from the old') || m.includes('same_password') || m.includes('should be different')) {
          setError('La nueva contraseña debe ser distinta a la anterior.')
        } else if (m.includes('at least') || m.includes('weak') || m.includes('characters') || m.includes('password')) {
          setError('La contraseña no cumple los requisitos. Probá una distinta y más larga.')
        } else {
          setError(error.message)
        }
        return
      }
      setDone(true)
      setTimeout(() => navigate('/'), 1200)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la contraseña.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center px-5">
      <div className="mb-10 text-center">
        <div className="w-14 h-14 bg-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/30">
          <span className="text-2xl">⚽</span>
        </div>
        <h1 className="text-white text-2xl font-bold tracking-tight">Nueva contraseña</h1>
      </div>

      {hasSession === false ? (
        <div className="w-full max-w-sm text-center space-y-3">
          <p className="text-gray-400 text-sm">El enlace expiró o no es válido. Pedí uno nuevo.</p>
          <button onClick={() => navigate('/forgot-password')} className="text-emerald-400 hover:text-emerald-300 text-sm font-medium">
            Pedir un nuevo enlace
          </button>
        </div>
      ) : done ? (
        <p className="text-emerald-300 text-sm">Contraseña actualizada. Redirigiendo...</p>
      ) : (
        <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-3">
          <div className="relative">
            <input
              type={show ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Nueva contraseña"
              autoComplete="new-password"
              className={`${inputClass} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShow(v => !v)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition-colors"
              tabIndex={-1}
            >
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2.5">
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}
          <button
            type="submit"
            disabled={saving || password.length < 6}
            className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-emerald-500/20"
          >
            {saving ? 'Guardando...' : 'Guardar contraseña'}
          </button>
        </form>
      )}
    </div>
  )
}
