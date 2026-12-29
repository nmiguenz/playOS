import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { Wordmark } from '@/components/layout/Wordmark'
import { loginSchema, type LoginFormData } from '@/utils/validation'
import logoPOS from '@/assets/logoPOS.png'
import { inputClass, errorClass } from '@/components/ui/form'


const WRONG_CREDENTIALS = 'Email, usuario o contraseña incorrectos.'

// Las dos devuelven el mensaje de error, o null si entró.
async function loginWithEmail(email: string, password: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  return error ? WRONG_CREDENTIALS : null
}

// El email de un username lo resuelve el servidor: acá no llega nunca.
async function loginWithUsername(username: string, password: string): Promise<string | null> {
  const { data, error } = await supabase.functions
    .invoke<{ access_token: string; refresh_token: string }>('login-with-username', { body: { username, password } })
  if (error || !data) {
    return error instanceof FunctionsHttpError && error.context.status === 400
      ? WRONG_CREDENTIALS
      : 'No pudimos entrar con tu usuario. Probá de nuevo o usá tu email.'
  }
  const { error: sessionError } = await supabase.auth.setSession(data)
  return sessionError ? 'No pudimos entrar con tu usuario. Probá de nuevo o usá tu email.' : null
}

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const redirectTo = searchParams.get('redirect') ?? '/'
  const [serverError, setServerError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({ resolver: zodResolver(loginSchema) })

  async function onSubmit(data: LoginFormData) {
    setServerError(null)
    const identifier = data.identifier.trim()
    const message = identifier.includes('@')
      ? await loginWithEmail(identifier, data.password)
      : await loginWithUsername(identifier, data.password)
    if (message) { setServerError(message); return }
    navigate(redirectTo)
  }

  async function handleGoogle() {
    setServerError(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: 'select_account' },
      },
    })
    if (error) {
      setServerError(/not enabled|Unsupported provider/i.test(error.message)
        ? 'El acceso con Google todavía no está habilitado.'
        : error.message)
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center px-5">

      {/* Brand */}
      <div className="mb-10 text-center">
        <img src={logoPOS} alt="PlayOS" className="w-20 h-20 object-contain mx-auto mb-4" />
        <Wordmark />
        <p className="text-fg-muted text-sm mt-1">Bienvenido de vuelta</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="w-full max-w-sm space-y-3">
        <div>
          <input {...register('identifier')} placeholder="Email o usuario" autoComplete="username" className={inputClass} />
          {errors.identifier && <p className={errorClass}>{errors.identifier.message}</p>}
        </div>

        <div>
          <div className="relative">
            <input
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              placeholder="Contraseña"
              className={`${inputClass} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(v => !v)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg transition-colors"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {errors.password && <p className={errorClass}>{errors.password.message}</p>}
        </div>

        {serverError && (
          <div className="bg-live/10 border border-live/20 rounded-xl px-4 py-2.5">
            <p className="text-live text-sm">{serverError}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-on-accent font-semibold rounded-xl py-3.5 transition-all mt-2"
        >
          {isSubmitting ? 'Ingresando...' : 'Ingresar'}
        </button>

        <div className="text-center">
          <Link to="/forgot-password" className="text-fg-muted hover:text-fg text-sm transition-colors">
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
      </form>

      <div className="w-full max-w-sm flex items-center gap-3 my-5">
        <div className="flex-1 h-px bg-surface-2" />
        <span className="text-fg-muted text-xs">o</span>
        <div className="flex-1 h-px bg-surface-2" />
      </div>

      {/* El blanco de Google es fijo: en tema claro hace falta un borde para que
          el botón no se funda con la página. */}
      <button
        onClick={handleGoogle}
        className="w-full max-w-sm flex items-center justify-center gap-3 bg-white border border-black/15 hover:bg-gray-100 text-gray-800 font-medium rounded-xl py-3.5 transition-all"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/>
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/>
          <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.05l3.01-2.33z"/>
          <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.47.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/>
        </svg>
        Continuar con Google
      </button>

      <p className="text-fg-muted text-sm text-center mt-8">
        ¿No tenés cuenta?{' '}
        <Link to="/register" className="text-accent hover:text-accent font-medium transition-colors">
          Registrate
        </Link>
      </p>
    </div>
  )
}
