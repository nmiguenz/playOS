import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import { LocationAutocomplete, type LocationValue } from '@/components/location/LocationAutocomplete'
import { Spinner } from '@/components/ui/Spinner'
import type { EventWithDetails } from '@/types/app.types'
import { inputClass, labelClass } from '@/components/ui/form'
import { SectionLabel } from '@/components/ui/Card'

type DefaultKey =
  | 'default_duration_minutes' | 'default_total_slots' | 'min_players'
  | 'late_cancel_hours' | 'voting_window_hours' | 'mvp_quorum_pct'

/** '' → null, para que la columna quede en "usá el valor de la app". */
const num = (v: number | '') => (v === '' ? null : v)

const DAYS = [
  { value: 0, label: 'Domingo' },
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
]


export function EditEventPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuthStore()

  const [event, setEvent] = useState<EventWithDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmFinish, setConfirmFinish] = useState(false)
  const [finishing, setFinishing] = useState(false)

  // Form state
  const [eventName, setEventName] = useState('')
  const [frequency, setFrequency] = useState<'weekly' | 'biweekly' | ''>('')
  const [dayOfWeek, setDayOfWeek] = useState<number | ''>('')
  const [startTime, setStartTime] = useState('')
  const [cutoffHours, setCutoffHours] = useState<number | ''>(6)
  // Vacío significa "el valor por defecto de la app".
  const [defaults, setDefaults] = useState<Record<DefaultKey, number | ''>>({
    default_duration_minutes: '',
    default_total_slots: '',
    min_players: '',
    late_cancel_hours: '',
    voting_window_hours: '',
    mvp_quorum_pct: '',
  })
  const setDefault = (k: DefaultKey, v: string) =>
    setDefaults(prev => ({ ...prev, [k]: v === '' ? '' : Number(v) }))

  const [location, setLocation] = useState<LocationValue>({
    location_name: '', location_address: '', location_lat: null, location_lng: null, place_id: null,
  })

  useEffect(() => {
    if (!id) return
    supabase.from('events').select('*').eq('id', id).single().then(({ data, error }) => {
      if (error || !data) { setLoading(false); return }

      const ev = data as EventWithDetails
      setEvent(ev)
      setEventName(ev.event_name)
      setFrequency(ev.frequency ?? '')
      setDayOfWeek(ev.day_of_week ?? '')
      setStartTime(ev.start_time ?? '')
      setCutoffHours(ev.confirm_cutoff_hours ?? 6)
      setDefaults({
        default_duration_minutes: ev.default_duration_minutes ?? '',
        default_total_slots: ev.default_total_slots ?? '',
        min_players: ev.min_players ?? '',
        late_cancel_hours: ev.late_cancel_hours ?? '',
        voting_window_hours: ev.voting_window_hours ?? '',
        mvp_quorum_pct: ev.mvp_quorum_pct ?? '',
      })
      setLocation({
        location_name: ev.location_name ?? '',
        location_address: ev.location_address ?? '',
        location_lat: ev.location_lat ?? null,
        location_lng: ev.location_lng ?? null,
        place_id: ev.place_id ?? null,
      })
      setLoading(false)
    })
  }, [id])

  // Redirect if not admin
  useEffect(() => {
    if (!id || !session) return
    supabase
      .from('event_members')
      .select('role')
      .eq('event_id', id)
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data || data.role !== 'admin') navigate(`/events/${id}`, { replace: true })
      })
  }, [id, session, navigate])

  async function handleFinishEvent() {
    if (!id) return
    setFinishing(true)
    await supabase.from('events').update({ is_active: false }).eq('id', id)
    navigate('/', { replace: true })
  }

  async function handleSave() {
    if (!id || !eventName.trim()) return
    setSaving(true)
    setServerError(null)

    const { error } = await supabase.from('events').update({
      event_name: eventName.trim(),
      frequency: frequency || null,
      day_of_week: dayOfWeek !== '' ? Number(dayOfWeek) : null,
      start_time: startTime || null,
      location_name: location.location_name || null,
      location_address: location.location_address || null,
      location_lat: location.location_lat,
      location_lng: location.location_lng,
      place_id: location.place_id,
      confirm_cutoff_hours: typeof cutoffHours === 'number' ? cutoffHours : 6,
      // Vacío = "usá el valor de la app"
      default_duration_minutes: num(defaults.default_duration_minutes),
      default_total_slots: num(defaults.default_total_slots),
      min_players: num(defaults.min_players),
      late_cancel_hours: num(defaults.late_cancel_hours) ?? 12,
      voting_window_hours: num(defaults.voting_window_hours) ?? 24,
      mvp_quorum_pct: num(defaults.mvp_quorum_pct) ?? 50,
    }).eq('id', id)

    if (error) {
      setServerError(error.message)
    } else {
      navigate(`/events/${id}`)
    }
    setSaving(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-canvas">
        <PageHeader title="Editar evento" />
        <p className="text-live p-4">Evento no encontrado.</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-canvas">
      <PageHeader title="Editar evento" />

      <div className="px-4 py-6 space-y-4">
        <div>
          <label className={labelClass}>Nombre del evento</label>
          <input
            value={eventName}
            onChange={e => setEventName(e.target.value)}
            placeholder="Liga Miércoles"
            className={inputClass}
          />
        </div>

        {/* Lugar habitual */}
        <LocationAutocomplete value={location} onChange={setLocation} nameLabel="Lugar habitual" />

        {/* Frecuencia */}
        <div>
          <label className={labelClass}>Frecuencia</label>
          <select
            value={frequency}
            onChange={e => setFrequency(e.target.value as 'weekly' | 'biweekly' | '')}
            className={inputClass}
          >
            <option value="" className="bg-surface">Sin definir</option>
            <option value="weekly" className="bg-surface">Semanal</option>
            <option value="biweekly" className="bg-surface">Quincenal</option>
          </select>
        </div>

        {/* Horario habitual */}
        <div>
          <label className={labelClass}>Día habitual</label>
          <select
            value={dayOfWeek}
            onChange={e => setDayOfWeek(e.target.value === '' ? '' : Number(e.target.value))}
            className={inputClass}
          >
            <option value="" className="bg-surface">Sin definir</option>
            {DAYS.map(d => (
              <option key={d.value} value={d.value} className="bg-surface">{d.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass}>Horario habitual</label>
          <input
            type="time"
            value={startTime}
            onChange={e => setStartTime(e.target.value)}
            className={inputClass}
          />
        </div>

        {/* Lo que hereda cada partido del evento. Todo se puede cambiar después,
            partido por partido. */}
        <div className="pt-2">
          <SectionLabel className="mb-1">Valores por defecto de los partidos</SectionLabel>
          <p className="text-2xs text-fg-muted mb-3">
            Cada partido nuevo del evento arranca con estos valores, y el admin cambia lo que quiera.
          </p>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Duración</label>
                <input
                  type="number" min={15} max={300} step={5} placeholder="60"
                  value={defaults.default_duration_minutes}
                  onChange={e => setDefault('default_duration_minutes', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Jugadores</label>
                <input
                  type="number" min={2} max={50} step={2} placeholder="14"
                  value={defaults.default_total_slots}
                  onChange={e => setDefault('default_total_slots', e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Plazo de confirmación</label>
              <input
                type="number" min={0} max={72}
                value={cutoffHours}
                onChange={e => setCutoffHours(e.target.value === '' ? '' : Number(e.target.value))}
                className={inputClass}
              />
              <p className="text-2xs text-fg-muted mt-1">
                Horas antes del partido en las que cierra la confirmación y entran los de la lista de espera.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Mínimo de jugadores</label>
                <input
                  type="number" min={2} max={50} placeholder="80% de los cupos"
                  value={defaults.min_players}
                  onChange={e => setDefault('min_players', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Cancelación tardía</label>
                <input
                  type="number" min={0} max={72} placeholder="12"
                  value={defaults.late_cancel_hours}
                  onChange={e => setDefault('late_cancel_hours', e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Ventana de votación</label>
                <input
                  type="number" min={1} max={168} placeholder="24"
                  value={defaults.voting_window_hours}
                  onChange={e => setDefault('voting_window_hours', e.target.value)}
                  className={inputClass}
                />
                <p className="text-2xs text-fg-muted mt-1">horas</p>
              </div>
              <div>
                <label className={labelClass}>Quórum de la figura</label>
                <input
                  type="number" min={1} max={100} placeholder="50"
                  value={defaults.mvp_quorum_pct}
                  onChange={e => setDefault('mvp_quorum_pct', e.target.value)}
                  className={inputClass}
                />
                <p className="text-2xs text-fg-muted mt-1">% que tiene que votar</p>
              </div>
            </div>
          </div>
        </div>

        {serverError && (
          <div className="bg-live/10 border border-live/20 rounded-xl px-4 py-2.5">
            <p className="text-live text-sm">{serverError}</p>
          </div>
        )}

        <button
          onClick={handleSave}
          disabled={saving || !eventName.trim()}
          className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-on-accent font-semibold rounded-xl py-3.5 transition-all"
        >
          {saving ? 'Guardando...' : 'Guardar cambios'}
        </button>

        {/* Danger zone */}
        <div className="pt-4 border-t border-border">
          {!confirmFinish ? (
            <button
              onClick={() => setConfirmFinish(true)}
              className="w-full border border-border hover:border-live text-fg-muted hover:text-live text-sm rounded-xl py-3 transition-colors"
            >
              Finalizar evento
            </button>
          ) : (
            <div className="bg-live/10 border border-live/30 rounded-xl p-4 space-y-3">
              <p className="text-live text-sm font-medium">¿Finalizar este evento?</p>
              <p className="text-fg-muted text-xs">El evento se archivará y no se podrán crear más partidos. Esta acción no se puede deshacer.</p>
              <div className="flex gap-3">
                <button
                  onClick={handleFinishEvent}
                  disabled={finishing}
                  className="flex-1 bg-live-solid hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold rounded-lg py-2.5 transition-colors"
                >
                  {finishing ? 'Finalizando...' : 'Sí, finalizar'}
                </button>
                <button
                  onClick={() => setConfirmFinish(false)}
                  className="flex-1 bg-surface-2 hover:bg-surface-2 text-fg text-sm font-semibold rounded-lg py-2.5 transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
