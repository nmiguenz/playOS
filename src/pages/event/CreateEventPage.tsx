import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { createEventSchema, type CreateEventFormData } from '@/utils/validation'
import { PageHeader } from '@/components/layout/PageHeader'

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 focus:bg-white/8 transition-all text-sm'

export function CreateEventPage() {
  const navigate = useNavigate()
  const { session } = useAuthStore()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError: setFormError,
  } = useForm<CreateEventFormData>({ resolver: zodResolver(createEventSchema) })

  async function onSubmit(data: CreateEventFormData) {
    if (!session) return

    const { data: event, error } = await supabase
      .from('events')
      .insert({
        event_name: data.event_name,
        event_type: 'recurring',
        frequency: data.frequency,
        day_of_week: data.day_of_week,
        start_time: data.start_time ?? null,
        main_organizer_id: session.user.id,
        confirm_cutoff_hours: Number.isFinite(data.confirm_cutoff_hours) ? data.confirm_cutoff_hours : 6,
      })
      .select()
      .single()

    if (error) {
      setFormError('root', { message: error.message })
      return
    }

    navigate(`/events/${event.id}`)
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader title="Nuevo evento" />

      <form onSubmit={handleSubmit(onSubmit)} className="px-4 py-6 space-y-4">
        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Nombre del evento</label>
          <input
            {...register('event_name')}
            placeholder="Fútbol de los jueves"
            className={inputClass}
          />
          {errors.event_name && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.event_name.message}</p>}
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Frecuencia</label>
          <select {...register('frequency')} defaultValue="" className={inputClass}>
            <option value="" disabled className="bg-gray-900">Seleccioná</option>
            <option value="weekly" className="bg-gray-900">Semanal</option>
            <option value="biweekly" className="bg-gray-900">Quincenal</option>
          </select>
          {errors.frequency && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.frequency.message}</p>}
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Día habitual</label>
          <select
            {...register('day_of_week', { valueAsNumber: true })}
            defaultValue=""
            className={inputClass}
          >
            <option value="" disabled className="bg-gray-900">Seleccioná</option>
            {DAYS.map((day, i) => (
              <option key={i} value={i} className="bg-gray-900">{day}</option>
            ))}
          </select>
          {errors.day_of_week && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.day_of_week.message}</p>}
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">
            Hora habitual <span className="text-gray-600">(opcional)</span>
          </label>
          <input
            {...register('start_time')}
            type="time"
            className={inputClass}
          />
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Horas de espera para invitados</label>
          <input
            {...register('confirm_cutoff_hours', { valueAsNumber: true })}
            type="number" placeholder="6" min={0} max={72}
            className={inputClass}
          />
          <p className="text-gray-600 text-[11px] mt-1 px-1">Hasta cuántas horas antes se espera a los invitados a confirmar. Cada partido del evento se crea con este valor (se puede cambiar por partido).</p>
          {errors.confirm_cutoff_hours && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.confirm_cutoff_hours.message}</p>}
        </div>

        {errors.root && <p className="text-red-400 text-sm">{errors.root.message}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-emerald-500/20"
        >
          {isSubmitting ? 'Creando...' : 'Crear evento'}
        </button>
      </form>
    </div>
  )
}
