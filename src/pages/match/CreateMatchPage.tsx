import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { createMatchSchema, type CreateMatchFormData } from '@/utils/validation'
import { findConfirmedOverlap, overlapMessage } from '@/utils/overlap'
import { adjustedAttendance, NEUTRAL_ATTENDANCE } from '@/utils/attendance'
import { PageHeader } from '@/components/layout/PageHeader'
import { LocationAutocomplete, type LocationValue } from '@/components/location/LocationAutocomplete'
import type { Database } from '@/types/database.types'

type Event = Database['public']['Tables']['events']['Row']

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

  const [location, setLocation] = useState<LocationValue>({
    location_name: preselectedLocationName,
    location_address: preselectedLocationAddress,
    location_lat: preselectedLocationLat ?? null,
    location_lng: preselectedLocationLng ?? null,
    place_id: preselectedPlaceId ?? null,
  })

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

  // Mantener el form (react-hook-form) sincronizado con el estado de ubicación
  useEffect(() => {
    setValue('location_name', location.location_name || undefined)
    setValue('location_address', location.location_address)
    setValue('location_lat', location.location_lat ?? undefined)
    setValue('location_lng', location.location_lng ?? undefined)
    setValue('place_id', location.place_id ?? undefined)
  }, [location, setValue])

  // Precargar el lugar habitual del evento cuando viene preseleccionado por URL
  // y no se pasó una ubicación explícita por query param.
  useEffect(() => {
    if (preselectedEventId && events.length > 0 && !preselectedLocationName) {
      handleEventChange(preselectedEventId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, preselectedEventId])

  // Pre-fill location from event when event is selected
  function handleEventChange(eventId: string) {
    setValue('event_id', eventId)
    if (!eventId) return
    const selectedEvent = events.find(e => e.id === eventId)
    if (!selectedEvent) return
    // Prefijar el plazo de espera de invitados con el del evento (se puede cambiar)
    setValue('confirm_cutoff_hours', selectedEvent.confirm_cutoff_hours ?? 6)
    if (selectedEvent.location_name && !location.location_name) {
      setLocation({
        location_name: selectedEvent.location_name,
        location_address: selectedEvent.location_address ?? '',
        location_lat: selectedEvent.location_lat ?? null,
        location_lng: selectedEvent.location_lng ?? null,
        place_id: selectedEvent.place_id ?? null,
      })
    }
  }

  async function onSubmit(data: CreateMatchFormData) {
    if (!session) return
    setServerError(null)

    // Si el organizador va a jugar, no permitir crear un partido que se solape
    // con otro donde ya está confirmado.
    if (willPlay) {
      const conflict = await findConfirmedOverlap(session.user.id, {
        id: '',
        match_date: data.match_date,
        start_time: data.start_time,
        estimated_duration_minutes: data.estimated_duration_minutes,
      })
      if (conflict) { setServerError(overlapMessage(conflict)); return }
    }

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
        confirm_cutoff_hours: Number.isFinite(data.confirm_cutoff_hours) ? data.confirm_cutoff_hours : 6,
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
      // Prioridad por promedio de asistencia ajustado (no por % crudo): así un
      // 1/1 no le gana a un habitué, y los sin historial quedan en el medio.
      const attPct = (userId: string) => {
        const s = attMap[userId]
        return s ? adjustedAttendance(s.played, s.total) : NEUTRAL_ATTENDANCE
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

        <LocationAutocomplete
          value={location}
          onChange={setLocation}
          addressError={errors.location_address?.message}
        />

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Cupos totales</label>
          <input
            {...register('total_slots', { valueAsNumber: true })}
            type="number" placeholder="22" min={2} max={50}
            className={inputClass}
          />
          {errors.total_slots && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.total_slots.message}</p>}
        </div>

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Horas de espera para invitados (antes del partido)</label>
          <input
            {...register('confirm_cutoff_hours', { valueAsNumber: true })}
            type="number" placeholder="6" min={0} max={72}
            className={inputClass}
          />
          <p className="text-gray-600 text-[11px] mt-1 px-1">Hasta cuántas horas antes se espera a los invitados a confirmar. Después, entran los de la lista de espera por prioridad.</p>
          {errors.confirm_cutoff_hours && <p className="text-red-400 text-xs mt-1.5 px-1">{errors.confirm_cutoff_hours.message}</p>}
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
