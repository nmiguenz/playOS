import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 focus:bg-white/8 transition-all text-sm'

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
    <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center px-5">
      <div className="mb-10 text-center">
        <div className="w-14 h-14 bg-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/30">
          <span className="text-2xl">⚽</span>
        </div>
        <h1 className="text-white text-2xl font-bold tracking-tight">Recuperar contraseña</h1>
        <p className="text-gray-500 text-sm mt-1">Te enviamos un enlace por email</p>
      </div>

      {sent ? (
        <div className="w-full max-w-sm space-y-4 text-center">
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-4">
            <p className="text-emerald-300 text-sm">Si existe una cuenta con ese email, te enviamos un enlace para restablecer la contraseña. Revisá tu casilla (y spam).</p>
          </div>
          <Link to="/login" className="inline-block text-emerald-400 hover:text-emerald-300 text-sm font-medium transition-colors">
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
            className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-emerald-500/20"
          >
            {sending ? 'Enviando...' : 'Enviar enlace'}
          </button>
          <p className="text-gray-500 text-sm text-center pt-2">
            <Link to="/login" className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors">Volver</Link>
          </p>
        </form>
      )}
    </div>
  )
}
