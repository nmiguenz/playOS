import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { completeProfileSchema, type CompleteProfileFormData } from '@/utils/validation'
import type { UserProfile } from '@/types/app.types'

const inputClass = 'w-full bg-surface-2 border border-border rounded-xl px-4 py-3 text-fg placeholder-gray-600 focus:outline-none focus:border-accent/60 focus:bg-surface-2 transition-all text-sm'

export function CompleteProfilePage() {
  const navigate = useNavigate()
  const { session, userProfile, loading, setUserProfile } = useAuthStore()

  const meta = (session?.user.user_metadata ?? {}) as Record<string, string>
  const identityData = (session?.user.identities?.[0]?.identity_data ?? {}) as Record<string, string>
  const guessedFirst = meta.given_name ?? (meta.full_name ?? meta.name ?? '').split(' ')[0] ?? ''
  const guessedLast = meta.family_name ?? (meta.full_name ?? meta.name ?? '').split(' ').slice(1).join(' ') ?? ''
  // Google puts the avatar in user_metadata and/or the identity data, under avatar_url or picture
  const googlePhoto = meta.avatar_url ?? meta.picture ?? identityData.avatar_url ?? identityData.picture ?? null

  const {
    register,
    handleSubmit,
    setError: setFormError,
    formState: { errors, isSubmitting },
  } = useForm<CompleteProfileFormData>({
    resolver: zodResolver(completeProfileSchema),
    defaultValues: { first_name: guessedFirst, last_name: guessedLast },
  })

  // If the user already has a profile or no session, leave this page.
  useEffect(() => {
    if (loading) return
    if (!session) { navigate('/login', { replace: true }); return }
    if (userProfile) { navigate('/', { replace: true }) }
  }, [loading, session, userProfile, navigate])

  async function onSubmit(data: CompleteProfileFormData) {
    if (!session) return

    // Safety net: if Supabase didn't link this Google identity to an existing
    // account, that email may already belong to another user — don't duplicate.
    const myEmail = session.user.email ?? ''
    if (myEmail) {
      const { data: existing } = await supabase
        .from('users')
        .select('id')
        .eq('email', myEmail)
        .maybeSingle()
      if (existing && existing.id !== session.user.id) {
        setFormError('root', { message: 'Ya existe una cuenta con este email. Iniciá sesión con tu contraseña.' })
        await supabase.auth.signOut()
        navigate('/login', { replace: true })
        return
      }
    }

    const { data: inserted, error } = await supabase.from('users').insert({
      id: session.user.id,
      username: data.username,
      first_name: data.first_name,
      last_name: data.last_name,
      email: session.user.email ?? '',
      date_of_birth: data.date_of_birth,
      city: data.city,
      country: data.country,
      general_position: data.general_position,
      profile_photo_url: googlePhoto,
    }).select().single()

    if (error) {
      const code = (error as { code?: string }).code
      if (code === '23505') {
        if (error.message.toLowerCase().includes('email')) {
          setFormError('root', { message: 'Ya existe una cuenta con este email. Iniciá sesión con tu contraseña.' })
        } else {
          setFormError('username', { message: 'Este username ya existe. Elegí otro.' })
        }
      } else {
        setFormError('root', { message: error.message })
      }
      return
    }

    setUserProfile(inserted as UserProfile)
    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center px-5 py-10">
      <div className="mb-8 text-center">
        <div className="w-14 h-14 bg-accent rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-accent/20">
          <span className="text-2xl">⚽</span>
        </div>
        <h1 className="text-fg text-2xl font-bold tracking-tight">Completá tu perfil</h1>
        <p className="text-fg-muted text-sm mt-1">Unos datos para terminar de crear tu cuenta</p>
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
          <label className="block text-fg-muted text-xs mb-1.5 px-1">Fecha de nacimiento</label>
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
            <option value="" disabled className="bg-surface">Posición</option>
            <option value="goalkeeper" className="bg-surface">Arquero</option>
            <option value="defender" className="bg-surface">Defensor</option>
            <option value="midfielder" className="bg-surface">Mediocampista</option>
            <option value="forward" className="bg-surface">Delantero</option>
          </select>
          {errors.general_position && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.general_position.message}</p>}
        </div>

        {errors.root && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2.5">
            <p className="text-red-400 text-sm">{errors.root.message}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-accent hover:bg-accent-hover active:scale-[0.98] disabled:opacity-50 text-on-accent font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-accent/20 mt-2"
        >
          {isSubmitting ? 'Guardando...' : 'Empezar a jugar'}
        </button>

        <button
          type="button"
          onClick={() => supabase.auth.signOut().then(() => navigate('/login', { replace: true }))}
          className="w-full text-fg-muted hover:text-fg text-sm py-2 transition-colors"
        >
          Cancelar
        </button>
      </form>
    </div>
  )
}
