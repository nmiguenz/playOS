import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import { LocationAutocomplete, type LocationValue } from '@/components/location/LocationAutocomplete'
import { Spinner } from '@/components/ui/Spinner'
import type { EventWithDetails } from '@/types/app.types'

const DAYS = [
  { value: 0, label: 'Domingo' },
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
]

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 focus:bg-white/8 transition-all text-sm'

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
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-gray-950">
        <PageHeader title="Editar evento" />
        <p className="text-red-400 p-4">Evento no encontrado.</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader title="Editar evento" />

      <div className="px-4 py-6 space-y-4">
        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Nombre del evento</label>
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
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Frecuencia</label>
          <select
            value={frequency}
            onChange={e => setFrequency(e.target.value as 'weekly' | 'biweekly' | '')}
            className={inputClass}
          >
            <option value="" className="bg-gray-900">Sin definir</option>
            <option value="weekly" className="bg-gray-900">Semanal</option>
            <option value="biweekly" className="bg-gray-900">Quincenal</option>
          </select>
        </div>

        {/* Horario habitual */}
        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Día habitual</label>
          <select
            value={dayOfWeek}
            onChange={e => setDayOfWeek(e.target.value === '' ? '' : Number(e.target.value))}
            className={inputClass}
          >
            <option value="" className="bg-gray-900">Sin definir</option>
            {DAYS.map(d => (
              <option key={d.value} value={d.value} className="bg-gray-900">{d.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Horario habitual</label>
          <input
            type="time"
            value={startTime}
            onChange={e => setStartTime(e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Horas de espera para invitados</label>
          <input
            type="number" min={0} max={72}
            value={cutoffHours}
            onChange={e => setCutoffHours(e.target.value === '' ? '' : Number(e.target.value))}
            className={inputClass}
          />
          <p className="text-gray-600 text-[11px] mt-1 px-1">Cada partido del evento se crea con este valor (se puede cambiar por partido).</p>
        </div>

        {serverError && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2.5">
            <p className="text-red-400 text-sm">{serverError}</p>
          </div>
        )}

        <button
          onClick={handleSave}
          disabled={saving || !eventName.trim()}
          className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-emerald-500/20"
        >
          {saving ? 'Guardando...' : 'Guardar cambios'}
        </button>

        {/* Danger zone */}
        <div className="pt-4 border-t border-gray-800">
          {!confirmFinish ? (
            <button
              onClick={() => setConfirmFinish(true)}
              className="w-full border border-gray-700 hover:border-red-500 text-gray-500 hover:text-red-400 text-sm rounded-xl py-3 transition-colors"
            >
              Finalizar evento
            </button>
          ) : (
            <div className="bg-red-950/40 border border-red-500/30 rounded-xl p-4 space-y-3">
              <p className="text-red-300 text-sm font-medium">¿Finalizar este evento?</p>
              <p className="text-gray-400 text-xs">El evento se archivará y no se podrán crear más partidos. Esta acción no se puede deshacer.</p>
              <div className="flex gap-3">
                <button
                  onClick={handleFinishEvent}
                  disabled={finishing}
                  className="flex-1 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg py-2.5 transition-colors"
                >
                  {finishing ? 'Finalizando...' : 'Sí, finalizar'}
                </button>
                <button
                  onClick={() => setConfirmFinish(false)}
                  className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-semibold rounded-lg py-2.5 transition-colors"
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
