import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { registerSchema, type RegisterFormData } from '@/utils/validation'

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 focus:bg-white/8 transition-all text-sm'

export function RegisterPage() {
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({ resolver: zodResolver(registerSchema) })

  async function onSubmit(data: RegisterFormData) {
    setServerError(null)

    const { data: authData, error: signUpError } = await supabase.auth.signUp({ email: data.email, password: data.password })
    if (signUpError) { setServerError(signUpError.message); return }
    if (!authData.user || !authData.session) {
      setServerError('Confirmación de email requerida. Deshabilitala en el dashboard de Supabase.')
      return
    }

    const { error: insertError } = await supabase.from('users').insert({
      id: authData.user.id,
      username: data.username,
      first_name: data.first_name,
      last_name: data.last_name,
      email: data.email,
      date_of_birth: data.date_of_birth,
      city: data.city,
      country: data.country,
      general_position: data.general_position,
    })

    if (insertError) {
      if ((insertError as { code?: string }).code === '23505') {
        setServerError('Este username ya existe. Elegí otro.')
      } else {
        setServerError(insertError.message)
      }
      await supabase.auth.signOut()
      return
    }

    navigate('/')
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
    <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center px-5 py-10">

      {/* Brand */}
      <div className="mb-8 text-center">
        <div className="w-14 h-14 bg-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/30">
          <span className="text-2xl">⚽</span>
        </div>
        <h1 className="text-white text-2xl font-bold tracking-tight">Crear cuenta</h1>
        <p className="text-gray-500 text-sm mt-1">Completá tus datos para empezar</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="w-full max-w-sm space-y-3">

        <div>
          <input {...register('username')} placeholder="Username" className={inputClass} />
          {errors.username && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.username.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <input {...register('first_name')} placeholder="Nombre" className={inputClass} />
            {errors.first_name && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.first_name.message}</p>}
          </div>
          <div>
            <input {...register('last_name')} placeholder="Apellido" className={inputClass} />
            {errors.last_name && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.last_name.message}</p>}
          </div>
        </div>

        <div>
          <input {...register('email')} type="email" placeholder="Email" className={inputClass} />
          {errors.email && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.email.message}</p>}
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
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition-colors"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {errors.password && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.password.message}</p>}
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Fecha de nacimiento</label>
          <input {...register('date_of_birth')} type="date" className={inputClass} />
          {errors.date_of_birth && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.date_of_birth.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <input {...register('city')} placeholder="Ciudad" className={inputClass} />
            {errors.city && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.city.message}</p>}
          </div>
          <div>
            <input {...register('country')} placeholder="País" className={inputClass} />
            {errors.country && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.country.message}</p>}
          </div>
        </div>

        <div>
          <select {...register('general_position')} defaultValue="" className={inputClass}>
            <option value="" disabled className="bg-gray-900">Posición</option>
            <option value="goalkeeper" className="bg-gray-900">Arquero</option>
            <option value="defender" className="bg-gray-900">Defensor</option>
            <option value="midfielder" className="bg-gray-900">Mediocampista</option>
            <option value="forward" className="bg-gray-900">Delantero</option>
          </select>
          {errors.general_position && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.general_position.message}</p>}
        </div>

        {serverError && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2.5">
            <p className="text-red-400 text-sm">{serverError}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-emerald-500/20 mt-2"
        >
          {isSubmitting ? 'Creando cuenta...' : 'Crear cuenta'}
        </button>
      </form>

      <div className="w-full max-w-sm flex items-center gap-3 my-5">
        <div className="flex-1 h-px bg-white/10" />
        <span className="text-gray-600 text-xs">o</span>
        <div className="flex-1 h-px bg-white/10" />
      </div>

      <button
        onClick={handleGoogle}
        className="w-full max-w-sm flex items-center justify-center gap-3 bg-white hover:bg-gray-100 active:scale-[0.98] text-gray-800 font-medium rounded-xl py-3.5 transition-all"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/>
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/>
          <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.05l3.01-2.33z"/>
          <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.47.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/>
        </svg>
        Continuar con Google
      </button>

      <p className="text-gray-500 text-sm text-center mt-8">
        ¿Ya tenés cuenta?{' '}
        <Link to="/login" className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors">
          Iniciá sesión
        </Link>
      </p>
    </div>
  )
}
