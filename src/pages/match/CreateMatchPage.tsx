import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Trophy, MapPin, Calendar, Clock, Settings2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { createMatchSchema, type CreateMatchFormData } from '@/utils/validation'
import { findConfirmedOverlap, overlapMessage } from '@/utils/overlap'
import { findPlaceName, type LatLng } from '@/utils/placeName'
import { bibOf } from '@/utils/bibs'
import { useCondensedHeader } from '@/hooks/useCondensedHeader'
import { AppBar } from '@/components/layout/AppBar'
import { LocationAutocomplete, type LocationValue } from '@/components/location/LocationAutocomplete'
import { FormRow, FormGroup } from '@/components/ui/FormRow'
import { Segmented } from '@/components/ui/Segmented'
import { Button } from '@/components/ui/Button'
import { SubmitBar } from '@/components/ui/SubmitBar'
import { Sheet } from '@/components/ui/Sheet'
import { SectionLabel } from '@/components/ui/Card'
import { errorClass } from '@/components/ui/form'
import type { Database } from '@/types/database.types'

type Event = Database['public']['Tables']['events']['Row']

// Formatos de 5v5 a 11v11. El "Otro" abre el input libre.
const FORMATS = [5, 6, 7, 8, 9, 10, 11]
const DEFAULT_PER_SIDE = 7
const DEFAULT_DURATION = 60

/** Los valores que no se piden en el cuerpo del formulario. */
interface Advanced {
  confirm_cutoff_hours: number
  min_players: number | ''
  late_cancel_hours: number
  voting_window_hours: number
  mvp_quorum_pct: number
}

const APP_DEFAULTS: Advanced = {
  confirm_cutoff_hours: 6,
  min_players: '',
  late_cancel_hours: 12,
  voting_window_hours: 24,
  mvp_quorum_pct: 50,
}

const bareInput = 'w-full bg-transparent text-sm text-fg mt-0.5 focus:outline-none'

export function CreateMatchPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { session, userProfile } = useAuthStore()
  const condensed = useCondensedHeader()

  const preselectedEventId = searchParams.get('event_id') ?? ''
  const preselectedDate = searchParams.get('match_date') ?? ''
  const preselectedTime = searchParams.get('start_time') ?? ''

  const [events, setEvents] = useState<Event[]>([])
  const [eventId, setEventId] = useState(preselectedEventId)
  const [perSide, setPerSide] = useState<number | null>(DEFAULT_PER_SIDE)
  const [totalSlots, setTotalSlots] = useState(DEFAULT_PER_SIDE * 2)
  const [advanced, setAdvanced] = useState<Advanced>(APP_DEFAULTS)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [willPlay, setWillPlay] = useState(true)
  const [serverError, setServerError] = useState<string | null>(null)

  const [location, setLocation] = useState<LocationValue>({
    location_name: searchParams.get('location_name') ?? '',
    location_address: searchParams.get('location_address') ?? '',
    location_lat: null,
    location_lng: null,
    place_id: null,
  })
  // Lo que el usuario editó a mano le gana a lo que hereda del evento.
  const locationEdited = useRef(false)

  const {
    register, handleSubmit, setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateMatchFormData>({
    resolver: zodResolver(createMatchSchema),
    defaultValues: {
      event_id: preselectedEventId,
      match_date: preselectedDate || undefined,
      start_time: preselectedTime || undefined,
      // Antes no había ningún default y el form fallaba si no se tocaban.
      estimated_duration_minutes: DEFAULT_DURATION,
      total_slots: DEFAULT_PER_SIDE * 2,
    },
  })

  // Los cupos viven acá y se replican a react-hook-form. Usar `watch()` haría
  // que el compilador de React descarte la memoización de toda la pantalla.
  function setSlots(n: number) {
    setTotalSlots(n)
    setValue('total_slots', n, { shouldValidate: true })
  }

  function editLocation(next: LocationValue) {
    locationEdited.current = true
    setLocation(next)
  }

  /** El nombre de la cancha en la dirección escrita, buscando cerca del evento. */
  function venueName(address: string) {
    const ev = events.find(e => e.id === eventId)
    const near: LatLng | null = ev?.location_lat != null && ev.location_lng != null
      ? { latitude: ev.location_lat, longitude: ev.location_lng }
      : null
    return findPlaceName(address, near)
  }

  async function fillVenueName() {
    const address = location.location_address
    if (location.name_source !== 'pending' || !address.trim()) return
    const name = await venueName(address)
    // Mientras Google respondía pudo cambiar la dirección o escribir un nombre.
    setLocation(prev => prev.name_source === 'pending' && prev.location_address === address
      ? { ...prev, location_name: name, name_source: undefined }
      : prev)
  }

  // Depende del ID y no del objeto `session`: Supabase emite una sesión nueva
  // cada vez que se vuelve a la app, y con el objeto como dependencia el evento
  // se volvía a aplicar encima de lo que ya se había editado.
  const userId = session?.user.id

  // Solo los eventos donde el usuario organiza o es admin: elegir un evento
  // auto-invita a todos sus miembros, así que no es para cualquier miembro.
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    ;(async () => {
      const { data } = await supabase
        .from('event_members')
        .select('role, events(*)')
        .eq('user_id', userId)
        .eq('status', 'active')
        .eq('role', 'admin')
      if (cancelled) return
      const rows = (data ?? []) as unknown as { events: Event | null }[]
      const mine = rows.map(r => r.events).filter((e): e is Event => !!e && e.is_active)
      setEvents(mine)

      // Ya con la lista en mano: el evento que vino por URL, o el favorito si
      // sos admin de él.
      const target = preselectedEventId || userProfile?.favorite_event_id
      const found = target ? mine.find(e => e.id === target) : undefined
      if (found) applyEvent(found)
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  // Mantener react-hook-form sincronizado con el estado de ubicación
  useEffect(() => {
    setValue('location_name', location.location_name || undefined)
    setValue('location_address', location.location_address)
    setValue('location_lat', location.location_lat ?? undefined)
    setValue('location_lng', location.location_lng ?? undefined)
    setValue('place_id', location.place_id ?? undefined)
  }, [location, setValue])

  // Al elegir un evento se hereda TODO lo que el evento define. El admin cambia
  // lo que quiera; lo que no toca, queda como está en el evento.
  function applyEvent(ev: Event | null) {
    setEventId(ev?.id ?? '')
    setValue('event_id', ev?.id ?? '')
    if (!ev) { setAdvanced(APP_DEFAULTS); return }

    if (ev.start_time) setValue('start_time', ev.start_time.slice(0, 5))
    if (ev.default_duration_minutes) setValue('estimated_duration_minutes', ev.default_duration_minutes)
    if (ev.default_total_slots) {
      setSlots(ev.default_total_slots)
      const half = ev.default_total_slots / 2
      setPerSide(FORMATS.includes(half) ? half : 0)
    }
    if (!locationEdited.current && (ev.location_name || ev.location_address)) {
      setLocation({
        location_name: ev.location_name ?? '',
        location_address: ev.location_address ?? '',
        location_lat: ev.location_lat ?? null,
        location_lng: ev.location_lng ?? null,
        place_id: ev.place_id ?? null,
      })
    }
    setAdvanced({
      confirm_cutoff_hours: ev.confirm_cutoff_hours ?? 6,
      min_players: ev.min_players ?? '',
      late_cancel_hours: ev.late_cancel_hours ?? 12,
      voting_window_hours: ev.voting_window_hours ?? 24,
      mvp_quorum_pct: ev.mvp_quorum_pct ?? 50,
    })
  }

  function pickFormat(n: number) {
    setPerSide(n)
    // "Otro" (0) deja los cupos como estaban para que se editen a mano.
    if (n > 0) setSlots(n * 2)
  }

  async function onSubmit(data: CreateMatchFormData) {
    if (!session) return
    setServerError(null)

    // El event_id puede venir por URL apuntando a un evento finalizado o a uno
    // donde el usuario no es admin. Solo vale si está en la lista que cargamos.
    const targetEvent = data.event_id
      ? events.find(e => e.id === data.event_id)
      : undefined
    if (data.event_id && !targetEvent) {
      setServerError('Ese evento ya no acepta partidos nuevos.')
      return
    }

    // No se puede crear un partido que se solape con otro donde ya vas.
    if (willPlay) {
      const conflict = await findConfirmedOverlap(session.user.id, {
        id: '',
        match_date: data.match_date,
        start_time: data.start_time,
        estimated_duration_minutes: data.estimated_duration_minutes,
      })
      if (conflict) { setServerError(overlapMessage(conflict)); return }
    }

    // Si tocó "Crear" sin que llegara el nombre de la cancha, se espera acá.
    const locationName = location.name_source === 'pending'
      ? await venueName(data.location_address)
      : data.location_name

    const { data: match, error } = await supabase
      .from('matches')
      .insert({
        match_date: data.match_date,
        start_time: data.start_time,
        estimated_duration_minutes: data.estimated_duration_minutes,
        location_name: locationName || null,
        location_address: data.location_address,
        location_lat: data.location_lat ?? null,
        location_lng: data.location_lng ?? null,
        place_id: data.place_id ?? null,
        total_slots: data.total_slots,
        confirm_cutoff_hours: advanced.confirm_cutoff_hours,
        min_players: advanced.min_players === '' ? null : advanced.min_players,
        late_cancel_hours: advanced.late_cancel_hours,
        voting_window_hours: advanced.voting_window_hours,
        mvp_quorum_pct: advanced.mvp_quorum_pct,
        // Las pecheras salen del evento. Sin evento, el par por defecto.
        bib_a: bibOf(targetEvent?.bib_a, 'A').id,
        bib_b: bibOf(targetEvent?.bib_b, 'B').id,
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

    // Se suma a todos los miembros del evento y el reparto invitado/espera lo
    // resuelve la RPC, que es la misma que corre después cada vez que cambia el
    // plantel. Antes esta pantalla tenía su propia copia de la regla de
    // prioridad, con el riesgo de que las dos se fueran separando.
    if (data.event_id) {
      const { data: members } = await supabase
        .from('event_members')
        .select('user_id')
        .eq('event_id', data.event_id)
        .eq('status', 'active')

      const invites = (members ?? [])
        .filter(m => m.user_id !== session.user.id)
        .map(m => ({
          match_id: match.id,
          user_id: m.user_id,
          role_in_match: 'player' as const,
          attendance_status: 'invited' as const,
        }))

      if (invites.length > 0) {
        await supabase.from('match_participants').insert(invites)
        await supabase.rpc('recompute_invitations', { p_match_id: match.id })
      }
    }

    navigate(`/matches/${match.id}`)
  }

  return (
    <div className="min-h-screen bg-canvas">
      <AppBar title="Nuevo partido" collapseTitle />

      <form onSubmit={handleSubmit(onSubmit)} className="px-4 pt-4 pb-32 space-y-5">
        {/* El título grande vive acá y se va cuando aparece en la barra */}
        <h1
          className={`text-xl font-bold text-fg transition-opacity duration-200 ${
            condensed ? 'opacity-0' : 'opacity-100'
          }`}
        >
          Nuevo partido
        </h1>

        {/* ── Evento y formato: definen todo lo demás ── */}
        <FormGroup>
          <FormRow icon={<Trophy size={18} />} label="Evento">
            <select
              value={eventId}
              onChange={e => applyEvent(events.find(ev => ev.id === e.target.value) ?? null)}
              className={bareInput}
            >
              <option value="" className="bg-surface">Sin evento — partido suelto</option>
              {events.map(e => (
                <option key={e.id} value={e.id} className="bg-surface">{e.event_name}</option>
              ))}
            </select>
          </FormRow>

          <div className="px-4 py-3.5">
            <SectionLabel className="mb-2">Formato</SectionLabel>
            <Segmented
              ariaLabel="Formato del partido"
              value={perSide}
              onChange={pickFormat}
              options={[
                ...FORMATS.map(n => ({ value: n, label: `${n}v${n}` })),
                { value: 0, label: 'Otro' },
              ]}
            />
            {perSide === 0 ? (
              <div className="mt-3">
                <input
                  type="number"
                  min={2} max={50} step={2}
                  value={totalSlots}
                  onChange={e => setSlots(Number(e.target.value))}
                  className="tabular w-24 bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-fg text-center focus:outline-none focus:border-accent"
                />
                <span className="text-xs text-fg-muted ml-2">jugadores en total</span>
              </div>
            ) : (
              <p className="tabular text-2xs text-fg-muted mt-2">
                {totalSlots} jugadores en total
              </p>
            )}
            {errors.total_slots && <p className={errorClass}>{errors.total_slots.message}</p>}
          </div>
        </FormGroup>

        {/* ── Cuándo y dónde ── */}
        <FormGroup>
          <FormRow icon={<MapPin size={18} />} label="Cancha">
            <div className="mt-1">
              <LocationAutocomplete value={location} onChange={editLocation} onAddressBlur={fillVenueName} bare />
            </div>
            {errors.location_address && <p className={errorClass}>{errors.location_address.message}</p>}
          </FormRow>

          <FormRow icon={<Calendar size={18} />} label="Fecha">
            <input type="date" {...register('match_date')} className={`${bareInput} tabular`} />
            {errors.match_date && <p className={errorClass}>{errors.match_date.message}</p>}
          </FormRow>

          <FormRow icon={<Clock size={18} />} label="Hora y duración">
            <div className="flex items-center gap-3 mt-0.5">
              <input type="time" {...register('start_time')} className="tabular bg-transparent text-sm text-fg focus:outline-none" />
              <span className="text-fg-muted">·</span>
              <input
                type="number" min={15} max={300} step={5}
                {...register('estimated_duration_minutes', { valueAsNumber: true })}
                className="tabular w-14 bg-transparent text-sm text-fg focus:outline-none"
              />
              <span className="text-xs text-fg-muted">min</span>
            </div>
            {(errors.start_time || errors.estimated_duration_minutes) && (
              <p className={errorClass}>
                {errors.start_time?.message ?? errors.estimated_duration_minutes?.message}
              </p>
            )}
          </FormRow>
        </FormGroup>

        {/* ── Lo fino ── */}
        <FormGroup>
          <FormRow
            icon={<Settings2 size={18} />}
            label="Ajustes avanzados"
            // Mostrar los valores dice más que cualquier etiqueta.
            value={
              <span className="tabular">
                Confirmación {advanced.confirm_cutoff_hours} h · mínimo{' '}
                {advanced.min_players === '' ? Math.ceil(totalSlots * 0.8) : advanced.min_players} jugadores
              </span>
            }
            onClick={() => setAdvancedOpen(true)}
          />
        </FormGroup>

        <label className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={willPlay}
            onChange={e => setWillPlay(e.target.checked)}
            className="accent-accent w-4 h-4"
          />
          <span className="text-sm text-fg">Juego este partido</span>
        </label>

        {serverError && (
          <div className="rounded-card border border-live/25 bg-live/10 px-4 py-2.5">
            <p className="text-sm text-live">{serverError}</p>
          </div>
        )}
      </form>

      {/* Botón fijo abajo, como en la referencia */}
      <SubmitBar>
        <Button full size="lg" disabled={isSubmitting} onClick={handleSubmit(onSubmit)}>
          {isSubmitting ? 'Creando…' : 'Crear partido'}
        </Button>
      </SubmitBar>

      <AdvancedSheet
        open={advancedOpen}
        onClose={() => setAdvancedOpen(false)}
        value={advanced}
        onChange={setAdvanced}
        totalSlots={totalSlots}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------

const NUM = 'tabular w-20 bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-fg text-center focus:outline-none focus:border-accent'

function AdvancedSheet({ open, onClose, value, onChange, totalSlots }: {
  open: boolean
  onClose: () => void
  value: Advanced
  onChange: (v: Advanced) => void
  totalSlots: number
}) {
  const set = <K extends keyof Advanced>(k: K, v: Advanced[K]) => onChange({ ...value, [k]: v })
  const autoMin = Math.ceil((totalSlots || 0) * 0.8)

  return (
    <Sheet open={open} onClose={onClose} title="Ajustes avanzados">
      <Field
        label="Plazo de confirmación"
        hint="Horas antes del partido en las que cierra la confirmación. Los que no respondieron liberan su lugar y entran los de la lista de espera."
      >
        <input
          type="number" min={0} max={72} className={NUM}
          value={value.confirm_cutoff_hours}
          onChange={e => set('confirm_cutoff_hours', Number(e.target.value))}
        />
        <span className="text-xs text-fg-muted">horas</span>
      </Field>

      <Field
        label="Mínimo de jugadores"
        hint={`Debajo de este número te avisamos que conviene cancelar. Si lo dejás vacío, usamos el 80% de los cupos (${autoMin}).`}
      >
        <input
          type="number" min={2} max={50} className={NUM}
          placeholder={String(autoMin)}
          value={value.min_players}
          onChange={e => set('min_players', e.target.value === '' ? '' : Number(e.target.value))}
        />
        <span className="text-xs text-fg-muted">jugadores</span>
      </Field>

      <Field
        label="Cancelación tardía"
        hint="Cancelar dentro de estas horas cuenta como bajarse tarde y descuenta puntos."
      >
        <input
          type="number" min={0} max={72} className={NUM}
          value={value.late_cancel_hours}
          onChange={e => set('late_cancel_hours', Number(e.target.value))}
        />
        <span className="text-xs text-fg-muted">horas</span>
      </Field>

      <Field
        label="Ventana de votación"
        hint="Cuánto tiempo después del partido se puede valorar, y con qué porcentaje de votos se revela la figura."
      >
        <input
          type="number" min={1} max={168} className={NUM}
          value={value.voting_window_hours}
          onChange={e => set('voting_window_hours', Number(e.target.value))}
        />
        <span className="text-xs text-fg-muted">horas</span>
        <input
          type="number" min={1} max={100} className={NUM}
          value={value.mvp_quorum_pct}
          onChange={e => set('mvp_quorum_pct', Number(e.target.value))}
        />
        <span className="text-xs text-fg-muted">%</span>
      </Field>

      <Button full onClick={onClose}>Listo</Button>
    </Sheet>
  )
}

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <SectionLabel>{label}</SectionLabel>
      <div className="flex items-center gap-2 flex-wrap">{children}</div>
      <p className="text-2xs text-fg-muted leading-snug">{hint}</p>
    </div>
  )
}
