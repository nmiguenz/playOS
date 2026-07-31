import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from 'react-router-dom'
import { Trophy, Repeat, Calendar, Clock, Hourglass } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { createEventSchema, type CreateEventFormData } from '@/utils/validation'
import { useCondensedHeader } from '@/hooks/useCondensedHeader'
import { AppBar } from '@/components/layout/AppBar'
import { FormRow, FormGroup } from '@/components/ui/FormRow'
import { Button } from '@/components/ui/Button'
import { errorClass } from '@/components/ui/form'

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

const bareInput = 'w-full bg-transparent text-sm text-fg mt-0.5 focus:outline-none'

export function CreateEventPage() {
  const navigate = useNavigate()
  const { session } = useAuthStore()
  const condensed = useCondensedHeader()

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
    <div className="min-h-screen bg-canvas">
      <AppBar title="Nuevo evento" collapseTitle />

      <form onSubmit={handleSubmit(onSubmit)} className="px-4 pt-4 pb-32 space-y-5">
        <h1
          className={`text-xl font-bold text-fg transition-opacity duration-200 ${
            condensed ? 'opacity-0' : 'opacity-100'
          }`}
        >
          Nuevo evento
        </h1>

        <FormGroup>
          <FormRow icon={<Trophy size={18} />} label="Nombre">
            <input
              {...register('event_name')}
              placeholder="Fútbol de los jueves"
              className={`${bareInput} placeholder:text-fg-muted`}
            />
            {errors.event_name && <p className={errorClass}>{errors.event_name.message}</p>}
          </FormRow>

          <FormRow icon={<Repeat size={18} />} label="Cada cuánto">
            <select {...register('frequency')} defaultValue="" className={bareInput}>
              <option value="" disabled className="bg-surface">Elegí una opción</option>
              <option value="weekly" className="bg-surface">Todas las semanas</option>
              <option value="biweekly" className="bg-surface">Cada quince días</option>
            </select>
            {errors.frequency && <p className={errorClass}>{errors.frequency.message}</p>}
          </FormRow>

          <FormRow icon={<Calendar size={18} />} label="Día">
            <select
              {...register('day_of_week', { valueAsNumber: true })}
              defaultValue=""
              className={bareInput}
            >
              <option value="" disabled className="bg-surface">Elegí un día</option>
              {DAYS.map((day, i) => (
                <option key={i} value={i} className="bg-surface">{day}</option>
              ))}
            </select>
            {errors.day_of_week && <p className={errorClass}>{errors.day_of_week.message}</p>}
          </FormRow>

          <FormRow icon={<Clock size={18} />} label="Hora habitual" hint="Opcional. Cada partido arranca con esta hora.">
            <input {...register('start_time')} type="time" className={`${bareInput} tabular`} />
          </FormRow>
        </FormGroup>

        <FormGroup>
          <FormRow
            icon={<Hourglass size={18} />}
            label="Plazo de confirmación"
            hint="Horas antes del partido en las que cierra la confirmación y entran los de la lista de espera. Cada partido del evento arranca con este valor."
          >
            <div className="flex items-center gap-2 mt-0.5">
              <input
                {...register('confirm_cutoff_hours', { valueAsNumber: true })}
                type="number" placeholder="6" min={0} max={72}
                className="tabular w-16 bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-sm text-fg text-center focus:outline-none focus:border-accent"
              />
              <span className="text-xs text-fg-muted">horas</span>
            </div>
            {errors.confirm_cutoff_hours && <p className={errorClass}>{errors.confirm_cutoff_hours.message}</p>}
          </FormRow>
        </FormGroup>

        {errors.root && (
          <div className="rounded-card border border-live/25 bg-live/10 px-4 py-2.5">
            <p className="text-sm text-live">{errors.root.message}</p>
          </div>
        )}
      </form>

      <div className="fixed bottom-0 left-0 right-0 bg-canvas/95 backdrop-blur-xl border-t border-border px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <Button full size="lg" disabled={isSubmitting} onClick={handleSubmit(onSubmit)}>
          {isSubmitting ? 'Creando…' : 'Crear evento'}
        </Button>
      </div>
    </div>
  )
}
