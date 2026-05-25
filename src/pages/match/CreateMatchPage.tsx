import { useEffect, useState, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { createMatchSchema, type CreateMatchFormData } from '@/utils/validation'
import { PageHeader } from '@/components/layout/PageHeader'
import type { Database } from '@/types/database.types'

type Event = Database['public']['Tables']['events']['Row']

const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string

interface GoogleSuggestion {
  placeId: string
  mainText: string
  secondaryText: string
}

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 focus:bg-white/8 transition-all text-sm'

export function CreateMatchPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preselectedEventId = searchParams.get('event_id') ?? ''
  const preselectedDate = searchParams.get('match_date') ?? ''
  const preselectedTime = searchParams.get('start_time') ?? ''
  const { session } = useAuthStore()

  const preselectedLocationName = searchParams.get('location_name') ?? ''
  const preselectedLocationAddress = searchParams.get('location_address') ?? ''
  const preselectedLocationLat = searchParams.get('location_lat') ? parseFloat(searchParams.get('location_lat')!) : undefined
  const preselectedLocationLng = searchParams.get('location_lng') ? parseFloat(searchParams.get('location_lng')!) : undefined
  const preselectedPlaceId = searchParams.get('place_id') ?? undefined

  const [events, setEvents] = useState<Event[]>([])
  const [willPlay, setWillPlay] = useState(true)
  const [serverError, setServerError] = useState<string | null>(null)

  // Location state
  const [locationName, setLocationName] = useState(preselectedLocationName)
  const [suggestions, setSuggestions] = useState<GoogleSuggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const locationTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateMatchFormData>({
    resolver: zodResolver(createMatchSchema),
    defaultValues: {
      event_id: preselectedEventId,
      match_date: preselectedDate || undefined,
      start_time: preselectedTime || undefined,
      location_name: preselectedLocationName || undefined,
      location_address: preselectedLocationAddress || undefined,
      location_lat: preselectedLocationLat,
      location_lng: preselectedLocationLng,
      place_id: preselectedPlaceId,
    },
  })

  useEffect(() => {
    if (!session) return
    supabase
      .from('events')
      .select('*')
      .eq('main_organizer_id', session.user.id)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setEvents(data ?? []))
  }, [session])

  // Pre-fill location from event when event is selected
  async function handleEventChange(eventId: string) {
    setValue('event_id', eventId)
    if (!eventId) return
    const selectedEvent = events.find(e => e.id === eventId)
    if (!selectedEvent) return
    if (selectedEvent.location_name && !locationName) {
      setLocationName(selectedEvent.location_name)
      setValue('location_name', selectedEvent.location_name)
      if (selectedEvent.location_address) {
        setValue('location_address', selectedEvent.location_address)
      }
      if (selectedEvent.location_lat) setValue('location_lat', selectedEvent.location_lat)
      if (selectedEvent.location_lng) setValue('location_lng', selectedEvent.location_lng)
      if (selectedEvent.place_id) setValue('place_id', selectedEvent.place_id)
    }
  }

  function handleLocationNameChange(value: string) {
    setLocationName(value)
    setValue('location_name', value || undefined)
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
    setValue('location_name', suggestion.mainText)

    // Check Supabase cache first (reusing mapbox_id column for Google place IDs)
    const { data: cached } = await supabase
      .from('places')
      .select('*')
      .eq('mapbox_id', suggestion.placeId)
      .maybeSingle()

    if (cached) {
      setValue('location_address', cached.address)
      setValue('location_lat', cached.lat)
      setValue('location_lng', cached.lng)
      setValue('place_id', cached.id)
      return
    }

    // Fetch place details from Google for address + coordinates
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

    setValue('location_address', address)
    setValue('location_lat', lat)
    setValue('location_lng', lng)
    setValue('place_id', inserted!.id)
  }

  function handleAddressChange(value: string) {
    setValue('location_address', value)
    // Clear coords if user manually edits address after selecting from autocomplete
    setValue('location_lat', undefined)
    setValue('location_lng', undefined)
    setValue('place_id', undefined)
  }

  async function onSubmit(data: CreateMatchFormData) {
    if (!session) return
    setServerError(null)

    const { data: match, error } = await supabase
      .from('matches')
      .insert({
        match_date: data.match_date,
        start_time: data.start_time,
        estimated_duration_minutes: data.estimated_duration_minutes,
        location_name: data.location_name || null,
        location_address: data.location_address,
        location_lat: data.location_lat ?? null,
        location_lng: data.location_lng ?? null,
        place_id: data.place_id ?? null,
        total_slots: data.total_slots,
        event_id: data.event_id || null,
        created_by: session.user.id,
      })
      .select()
      .single()

    if (error) { setServerError(error.message); return }

    if (willPlay) {
      await supabase.from('match_participants').insert({
        match_id: match.id,
        user_id: session.user.id,
        role_in_match: 'both',
        attendance_status: 'confirmed',
      })
    }

    // Auto-invite event members with priority based on actual attendance %
    if (data.event_id) {
      // Step 1: get all finished matches for this event to compute attendance %
      const { data: finishedMatches } = await supabase
        .from('matches')
        .select('id')
        .eq('event_id', data.event_id)
        .eq('status', 'finished')

      const finishedIds = (finishedMatches ?? []).map(m => m.id)
      const attMap: Record<string, { played: number; total: number }> = {}

      if (finishedIds.length > 0) {
        const { data: attData } = await supabase
          .from('match_participants')
          .select('user_id, attendance_status')
          .in('match_id', finishedIds)
          .in('attendance_status', ['confirmed', 'absent'])
        for (const row of (attData ?? [])) {
          if (!row.user_id) continue
          if (!attMap[row.user_id]) attMap[row.user_id] = { played: 0, total: 0 }
          attMap[row.user_id].total++
          if (row.attendance_status === 'confirmed') attMap[row.user_id].played++
        }
      }

      // attendance % for sorting: members with no history = 0, so they're lower priority
      const attPct = (userId: string) => {
        const s = attMap[userId]
        return s && s.total > 0 ? s.played / s.total : 0
      }

      // Step 2: get event members
      type MemberWithUser = { user_id: string; users: { last_name: string } }
      const { data: rawMembers } = await supabase
        .from('event_members')
        .select('user_id, users(last_name)')
        .eq('event_id', data.event_id)
        .eq('status', 'active')

      const others = ((rawMembers as unknown as MemberWithUser[]) ?? [])
        .filter(m => m.user_id !== session.user.id)

      // Step 3: sort by attendance % DESC, last_name ASC
      const sorted = [...others].sort((a, b) => {
        const diff = attPct(b.user_id) - attPct(a.user_id)
        if (diff !== 0) return diff
        return a.users.last_name.localeCompare(b.users.last_name)
      })

      const takenSlots = willPlay ? 1 : 0
      const availableSlots = data.total_slots - takenSlots

      // Invited = top players by attendance %, extended to include anyone TIED with the
      // cutoff player's %. So if slots are 8 but the 8th and 9th share the same %, both are
      // invited and whoever confirms first plays. First matches (everyone at 0%) → all
      // invited. As history accumulates and %s diverge, only the highest-% players remain.
      let invitedIds: Set<string>
      if (availableSlots <= 0) {
        invitedIds = new Set()
      } else if (sorted.length <= availableSlots) {
        invitedIds = new Set(sorted.map(m => m.user_id))
      } else {
        const cutoffPct = attPct(sorted[availableSlots - 1].user_id)
        invitedIds = new Set(sorted.filter(m => attPct(m.user_id) >= cutoffPct).map(m => m.user_id))
      }

      const invites = sorted.map(m => ({
        match_id: match.id,
        user_id: m.user_id,
        role_in_match: 'player' as const,
        attendance_status: invitedIds.has(m.user_id) ? ('invited' as const) : ('waitlist' as const),
      }))

      if (invites.length > 0) {
        await supabase.from('match_participants').insert(invites)
      }
    }

    navigate(`/matches/${match.id}`)
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader title="Nuevo partido" />

      <form onSubmit={handleSubmit(onSubmit)} className="px-4 py-6 space-y-4">

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Fecha</label>
          <input {...register('match_date')} type="date" className={inputClass} />
          {errors.match_date && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.match_date.message}</p>}
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Hora</label>
          <input {...register('start_time')} type="time" className={inputClass} />
          {errors.start_time && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.start_time.message}</p>}
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Duración (minutos)</label>
          <input
            {...register('estimated_duration_minutes', { valueAsNumber: true })}
            type="number" placeholder="90" min={15} max={300}
            className={inputClass}
          />
          {errors.estimated_duration_minutes && (
            <p className="text-red-400 text-xs mt-1.5 px-1">{errors.estimated_duration_minutes.message}</p>
          )}
        </div>

        {/* Location: nombre (opcional, con autocomplete) */}
        <div className="relative">
          <label className="block text-gray-500 text-xs mb-1.5 px-1">
            Nombre del lugar <span className="text-gray-600">(opcional)</span>
          </label>
          <div className="relative">
            <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" />
            <input
              value={locationName}
              onChange={(e) => handleLocationNameChange(e.target.value)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
              placeholder="Club Atlético, Estadio..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <input type="hidden" {...register('location_name')} />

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

        {/* Dirección (requerida, auto-filled o manual) */}
        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Dirección</label>
          <input
            {...register('location_address')}
            onChange={(e) => handleAddressChange(e.target.value)}
            placeholder="Av. Figueroa Alcorta 7597, Buenos Aires"
            className={inputClass}
          />
          {errors.location_address && (
            <p className="text-red-400 text-xs mt-1.5 px-1">{errors.location_address.message}</p>
          )}
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Cupos totales</label>
          <input
            {...register('total_slots', { valueAsNumber: true })}
            type="number" placeholder="22" min={2} max={50}
            className={inputClass}
          />
          {errors.total_slots && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.total_slots.message}</p>}
        </div>

        {events.length > 0 && (
          <div>
            <label className="block text-gray-500 text-xs mb-1.5 px-1">Evento (opcional)</label>
            <select
              {...register('event_id')}
              defaultValue={preselectedEventId}
              onChange={e => handleEventChange(e.target.value)}
              className={inputClass}
            >
              <option value="" className="bg-gray-900">Sin evento</option>
              {events.map((e) => (
                <option key={e.id} value={e.id} className="bg-gray-900">{e.event_name}</option>
              ))}
            </select>
          </div>
        )}

        <label className="flex items-center gap-3 bg-white/4 border border-white/6 rounded-xl px-4 py-3 cursor-pointer">
          <input
            type="checkbox"
            checked={willPlay}
            onChange={(e) => setWillPlay(e.target.checked)}
            className="accent-emerald-500 w-4 h-4"
          />
          <span className="text-white text-sm">¿Vas a jugar en este partido?</span>
        </label>

        {serverError && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2.5">
            <p className="text-red-400 text-sm">{serverError}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl py-3.5 transition-all shadow-lg shadow-emerald-500/20"
        >
          {isSubmitting ? 'Creando...' : 'Crear partido'}
        </button>
      </form>
    </div>
  )
}
