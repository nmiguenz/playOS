import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'

const inputClass = 'w-full bg-surface-2 border border-border rounded-xl px-4 py-3 text-fg placeholder-gray-600 focus:outline-none focus:border-accent/60 focus:bg-surface-2 transition-all text-sm'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    setSending(true)
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setSending(false)
    if (error) { setError(error.message); return }
    setSent(true)
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center px-5">
      <div className="mb-10 text-center">
        <div className="w-14 h-14 bg-accent rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-accent/20">
          <span className="text-2xl">⚽</span>
        </div>
        <h1 className="text-fg text-2xl font-bold tracking-tight">Recuperar contraseña</h1>
        <p className="text-fg-muted text-sm mt-1">Te enviamos un enlace por email</p>
      </div>

      {sent ? (
        <div className="w-full max-w-sm space-y-4 text-center">
          <div className="bg-accent/10 border border-accent/20 rounded-xl px-4 py-4">
            <p className="text-accent text-sm">Si existe una cuenta con ese email, te enviamos un enlace para restablecer la contraseña. Revisá tu casilla (y spam).</p>
          </div>
          <Link to="/login" className="inline-block text-accent hover:text-accent text-sm font-medium transition-colors">
            Volver a ingresar
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-3">
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Tu email"
            autoComplete="email"
            className={inputClass}
          />
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2.5">
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}
          <button
            type="submit"
            disabled={sending || !email.trim()}
            className="w-full bg-accent hover:bg-accent-hover active:scale-[0.98] disabled:opacity-50 text-on-accent font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-accent/20"
          >
            {sending ? 'Enviando...' : 'Enviar enlace'}
          </button>
          <p className="text-fg-muted text-sm text-center pt-2">
            <Link to="/login" className="text-accent hover:text-accent font-medium transition-colors">Volver</Link>
          </p>
        </form>
      )}
    </div>
  )
}
