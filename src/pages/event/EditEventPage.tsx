import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import type { EventWithDetails } from '@/types/app.types'

const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string

interface GoogleSuggestion {
  placeId: string
  mainText: string
  secondaryText: string
}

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

  // Location state
  const [locationName, setLocationName] = useState('')
  const [locationAddress, setLocationAddress] = useState('')
  const [locationLat, setLocationLat] = useState<number | null>(null)
  const [locationLng, setLocationLng] = useState<number | null>(null)
  const [placeId, setPlaceId] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<GoogleSuggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const locationTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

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
      setLocationName(ev.location_name ?? '')
      setLocationAddress(ev.location_address ?? '')
      setLocationLat(ev.location_lat ?? null)
      setLocationLng(ev.location_lng ?? null)
      setPlaceId(ev.place_id ?? null)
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

  function handleLocationNameChange(value: string) {
    setLocationName(value)
    setPlaceId(null)
    setSuggestions([])
    if (locationTimeout.current) clearTimeout(locationTimeout.current)
    if (value.trim().length < 3) { setShowSuggestions(false); return }

    locationTimeout.current = setTimeout(async () => {
      if (!GOOGLE_KEY) return
      const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': GOOGLE_KEY },
        body: JSON.stringify({ input: value, languageCode: 'es' }),
      })
      const json = await res.json()
      const items: GoogleSuggestion[] = (json.suggestions ?? []).map(
        (s: { placePrediction: { placeId: string; structuredFormat: { mainText: { text: string }; secondaryText: { text: string } } } }) => ({
          placeId: s.placePrediction.placeId,
          mainText: s.placePrediction.structuredFormat.mainText.text,
          secondaryText: s.placePrediction.structuredFormat.secondaryText?.text ?? '',
        }),
      )
      setSuggestions(items)
      setShowSuggestions(items.length > 0)
    }, 400)
  }

  async function handlePlaceSelect(suggestion: GoogleSuggestion) {
    setShowSuggestions(false)
    setSuggestions([])
    setLocationName(suggestion.mainText)

    const { data: cached } = await supabase
      .from('places')
      .select('*')
      .eq('mapbox_id', suggestion.placeId)
      .maybeSingle()

    if (cached) {
      setLocationAddress(cached.address)
      setLocationLat(cached.lat)
      setLocationLng(cached.lng)
      setPlaceId(cached.id)
      return
    }

    const res = await fetch(
      `https://places.googleapis.com/v1/places/${suggestion.placeId}?fields=id,displayName,formattedAddress,location`,
      { headers: { 'X-Goog-Api-Key': GOOGLE_KEY } },
    )
    const detail = await res.json()
    const address: string = detail.formattedAddress ?? `${suggestion.mainText}, ${suggestion.secondaryText}`
    const lat: number = detail.location?.latitude ?? 0
    const lng: number = detail.location?.longitude ?? 0

    const { data: inserted } = await supabase
      .from('places')
      .insert({ mapbox_id: suggestion.placeId, name: suggestion.mainText, address, lat, lng })
      .select()
      .single()

    setLocationAddress(address)
    setLocationLat(lat)
    setLocationLng(lng)
    setPlaceId(inserted!.id)
  }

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
      location_name: locationName || null,
      location_address: locationAddress || null,
      location_lat: locationLat,
      location_lng: locationLng,
      place_id: placeId,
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
        <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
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
        <div className="relative">
          <label className="block text-gray-500 text-xs mb-1.5 px-1">
            Lugar habitual <span className="text-gray-600">(opcional)</span>
          </label>
          <div className="relative">
            <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" />
            <input
              value={locationName}
              onChange={e => handleLocationNameChange(e.target.value)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
              placeholder="Club Atlético, Estadio..."
              className={`${inputClass} pl-9`}
            />
          </div>

          {showSuggestions && (
            <ul className="absolute z-20 left-0 right-0 mt-1 bg-gray-900 border border-white/10 rounded-xl overflow-hidden shadow-2xl">
              {suggestions.map((s) => (
                <li
                  key={s.placeId}
                  onMouseDown={() => handlePlaceSelect(s)}
                  className="px-4 py-3 cursor-pointer hover:bg-white/5 border-b border-white/5 last:border-0"
                >
                  <p className="text-white text-sm font-medium">{s.mainText}</p>
                  <p className="text-gray-500 text-xs mt-0.5 truncate">{s.secondaryText}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {locationAddress && (
          <div>
            <label className="block text-gray-500 text-xs mb-1.5 px-1">Dirección</label>
            <input
              value={locationAddress}
              onChange={e => { setLocationAddress(e.target.value); setLocationLat(null); setLocationLng(null); setPlaceId(null) }}
              placeholder="Av. Corrientes 1234, Buenos Aires"
              className={inputClass}
            />
          </div>
        )}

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
