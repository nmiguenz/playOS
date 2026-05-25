import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import type { Database } from '@/types/database.types'

type Match = Database['public']['Tables']['matches']['Row']

const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string

interface GoogleSuggestion {
  placeId: string
  mainText: string
  secondaryText: string
}

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 focus:bg-white/8 transition-all text-sm'

export function EditMatchPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuthStore()

  const [match, setMatch] = useState<Match | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const [matchDate, setMatchDate] = useState('')
  const [startTime, setStartTime] = useState('')
  const [duration, setDuration] = useState<number | ''>('')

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
    supabase.from('matches').select('*').eq('id', id).single().then(({ data }) => {
      if (!data) { setLoading(false); return }
      if (data.created_by !== session?.user.id) { navigate(`/matches/${id}`, { replace: true }); return }
      setMatch(data)
      setMatchDate(data.match_date)
      setStartTime(data.start_time?.slice(0, 5) ?? '')
      setDuration(data.estimated_duration_minutes)
      setLocationName(data.location_name ?? '')
      setLocationAddress(data.location_address ?? '')
      setLocationLat(data.location_lat ?? null)
      setLocationLng(data.location_lng ?? null)
      setPlaceId(data.place_id ?? null)
      setLoading(false)
    })
  }, [id, session?.user.id, navigate])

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

    const { data: cached } = await supabase.from('places').select('*').eq('mapbox_id', suggestion.placeId).maybeSingle()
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

  async function handleSave() {
    if (!id || !matchDate || !startTime || !locationAddress.trim() || typeof duration !== 'number') {
      setServerError('Completá fecha, hora, duración y dirección.')
      return
    }
    setSaving(true)
    setServerError(null)
    const { error } = await supabase.from('matches').update({
      match_date: matchDate,
      start_time: startTime,
      estimated_duration_minutes: duration,
      location_name: locationName || null,
      location_address: locationAddress,
      location_lat: locationLat,
      location_lng: locationLng,
      place_id: placeId,
    }).eq('id', id)

    if (error) setServerError(error.message)
    else navigate(`/matches/${id}`)
    setSaving(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!match) {
    return (
      <div className="min-h-screen bg-gray-950">
        <PageHeader title="Editar partido" />
        <p className="text-red-400 p-4">Partido no encontrado.</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader title="Editar partido" />

      <div className="px-4 py-6 space-y-4">
        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Fecha</label>
          <input type="date" value={matchDate} onChange={e => setMatchDate(e.target.value)} className={inputClass} />
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Hora</label>
          <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className={inputClass} />
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Duración (minutos)</label>
          <input
            type="number" min={15} max={300}
            value={duration}
            onChange={e => setDuration(e.target.value === '' ? '' : Number(e.target.value))}
            className={inputClass}
          />
        </div>

        <div className="relative">
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Nombre del lugar <span className="text-gray-600">(opcional)</span></label>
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

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Dirección</label>
          <input
            value={locationAddress}
            onChange={e => { setLocationAddress(e.target.value); setLocationLat(null); setLocationLng(null); setPlaceId(null) }}
            placeholder="Av. Figueroa Alcorta 7597, Buenos Aires"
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
          disabled={saving}
          className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-emerald-500/20"
        >
          {saving ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </div>
  )
}
