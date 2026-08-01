import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { Trophy, Repeat, Calendar, Clock, MapPin, Shirt } from 'lucide-react'
import { BibPicker } from '@/components/ui/BibPicker'
import { bibOf, DEFAULT_BIB_A, DEFAULT_BIB_B, type BibId } from '@/utils/bibs'
import { formatTime } from '@/utils/formatters'
import { AppBar } from '@/components/layout/AppBar'
import { useCondensedHeader } from '@/hooks/useCondensedHeader'
import { FormRow, FormGroup } from '@/components/ui/FormRow'
import { LocationAutocomplete, type LocationValue } from '@/components/location/LocationAutocomplete'
import { Spinner } from '@/components/ui/Spinner'
import type { EventWithDetails } from '@/types/app.types'
import { inputClass, labelClass } from '@/components/ui/form'
import { SectionLabel } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { SubmitBar } from '@/components/ui/SubmitBar'

type DefaultKey =
  | 'default_duration_minutes' | 'default_total_slots' | 'min_players'
  | 'late_cancel_hours' | 'voting_window_hours' | 'mvp_quorum_pct'

/** '' → null, para que la columna quede en "usá el valor de la app". */
const num = (v: number | '') => (v === '' ? null : v)

const bareInput = 'w-full bg-transparent text-sm text-fg mt-0.5 focus:outline-none'

interface PendingMatch {
  id: string
  match_date: string
  start_time: string
  location_name: string | null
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


export function EditEventPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuthStore()

  const condensed = useCondensedHeader()

  const [event, setEvent] = useState<EventWithDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmFinish, setConfirmFinish] = useState(false)
  const [finishing, setFinishing] = useState(false)
  // Partidos del evento todavía sin jugar, y si se cancelan junto con el evento.
  const [pendingMatches, setPendingMatches] = useState<PendingMatch[]>([])
  const [cancelPending, setCancelPending] = useState(true)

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

  const [bibA, setBibA] = useState<BibId>(DEFAULT_BIB_A)
  const [bibB, setBibB] = useState<BibId>(DEFAULT_BIB_B)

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
      setBibA(bibOf(ev.bib_a, 'A').id)
      setBibB(bibOf(ev.bib_b, 'B').id)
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

  // Al abrir la confirmación se buscan los partidos que quedarían huérfanos:
  // vivos, en un evento que se archiva, convocando gente para siempre.
  async function startFinish() {
    if (!id) return
    setConfirmFinish(true)
    const { data } = await supabase
      .from('matches')
      .select('id, match_date, start_time, location_name')
      .eq('event_id', id)
      .in('status', ['created', 'full'])
      .order('match_date', { ascending: true })
    setPendingMatches(data ?? [])
  }

  async function handleFinishEvent() {
    if (!id || !event?.is_active) return
    setFinishing(true)

    // Primero los partidos: si se archivara el evento antes, cancelarlos
    // seguiría funcionando, pero deja una ventana en la que el evento está
    // muerto y los partidos siguen convocando.
    if (cancelPending && pendingMatches.length > 0) {
      await supabase
        .from('matches')
        .update({ status: 'cancelled' })
        .in('id', pendingMatches.map(m => m.id))
    }

    await supabase.from('events').update({ is_active: false }).eq('id', id)
    navigate('/', { replace: true })
  }

  async function handleSave() {
    // Un evento archivado no se edita, ni siquiera forzando el submit.
    if (!id || !eventName.trim() || !event?.is_active) return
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
      bib_a: bibA,
      bib_b: bibB,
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
        <AppBar title="Editar evento" />
        <p className="text-live p-4">Evento no encontrado.</p>
      </div>
    )
  }

  const isFinished = !event.is_active

  return (
    <div className="min-h-screen bg-canvas">
      <AppBar title={isFinished ? 'Evento finalizado' : 'Editar evento'} collapseTitle />

      {/* Un evento archivado se puede mirar, no tocar: `fieldset disabled`
          apaga de una todos los campos y botones que tiene adentro. */}
      <fieldset disabled={isFinished} className="block min-w-0 px-4 pt-4 pb-32 space-y-5">
        <h1
          className={`text-xl font-bold text-fg transition-opacity duration-200 ${
            condensed ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {isFinished ? 'Evento finalizado' : 'Editar evento'}
        </h1>

        {isFinished && (
          <div className="rounded-card border border-border bg-surface px-4 py-3">
            <p className="text-sm font-medium text-fg">Este evento está archivado</p>
            <p className="text-xs text-fg-muted mt-0.5">
              Queda como historial: se ven los partidos y la tabla de posiciones, pero ya no se
              cambia su configuración ni se crean partidos nuevos.
            </p>
          </div>
        )}

        <FormGroup>
          <FormRow icon={<Trophy size={18} />} label="Nombre">
            <input
              value={eventName}
              onChange={e => setEventName(e.target.value)}
              placeholder="Fútbol de los jueves"
              className={`${bareInput} placeholder:text-fg-muted`}
            />
          </FormRow>

          <FormRow icon={<Repeat size={18} />} label="Cada cuánto">
            <select
              value={frequency}
              onChange={e => setFrequency(e.target.value as 'weekly' | 'biweekly' | '')}
              className={bareInput}
            >
              <option value="" className="bg-surface">Sin definir</option>
              <option value="weekly" className="bg-surface">Todas las semanas</option>
              <option value="biweekly" className="bg-surface">Cada quince días</option>
            </select>
          </FormRow>

          <FormRow icon={<Calendar size={18} />} label="Día">
            <select
              value={dayOfWeek}
              onChange={e => setDayOfWeek(e.target.value === '' ? '' : Number(e.target.value))}
              className={bareInput}
            >
              <option value="" className="bg-surface">Sin definir</option>
              {DAYS.map(d => (
                <option key={d.value} value={d.value} className="bg-surface">{d.label}</option>
              ))}
            </select>
          </FormRow>

          <FormRow icon={<Clock size={18} />} label="Hora habitual">
            <input
              type="time"
              value={startTime}
              onChange={e => setStartTime(e.target.value)}
              className={`${bareInput} tabular`}
            />
          </FormRow>
        </FormGroup>

        <FormGroup>
          <FormRow icon={<MapPin size={18} />} label="Cancha habitual">
            <div className="mt-1">
              <LocationAutocomplete value={location} onChange={setLocation} bare />
            </div>
          </FormRow>

          <FormRow
            icon={<Shirt size={18} />}
            label="Pecheras"
            hint="Los colores con los que se dividen los equipos. Cada partido del evento los hereda."
          >
            <BibPicker valueA={bibA} valueB={bibB} onChange={(a, b) => { setBibA(a); setBibB(b) }} />
          </FormRow>
        </FormGroup>

        {/* Lo que hereda cada partido del evento. Todo se puede cambiar después,
            partido por partido. */}
        <div className="rounded-card border border-border bg-surface p-4">
          <SectionLabel className="mb-1">Valores por defecto de los partidos</SectionLabel>
          <p className="text-2xs text-fg-muted mb-4">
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
          <div className="rounded-card border border-live/25 bg-live/10 px-4 py-2.5">
            <p className="text-sm text-live">{serverError}</p>
          </div>
        )}

        {/* Un evento ya finalizado no se vuelve a finalizar */}
        {!isFinished && (
        <div className="pt-2 border-t border-border">
          {!confirmFinish ? (
            <Button variant="danger" full size="sm" onClick={startFinish}>
              Finalizar evento
            </Button>
          ) : (
            <div className="rounded-card border border-live/30 bg-live/10 p-4 space-y-3">
              <p className="text-sm font-medium text-live">¿Finalizar este evento?</p>
              <p className="text-xs text-fg-muted">
                El evento se archiva y no se pueden crear más partidos. No se puede deshacer.
              </p>

              {pendingMatches.length > 0 && (
                <div className="rounded-card border border-border bg-surface p-3 space-y-2">
                  <p className="text-xs text-fg">
                    Quedan <span className="tabular font-semibold">{pendingMatches.length}</span>{' '}
                    partido{pendingMatches.length > 1 ? 's' : ''} sin jugar:
                  </p>
                  <ul className="space-y-0.5">
                    {pendingMatches.slice(0, 4).map(m => (
                      <li key={m.id} className="text-2xs text-fg-muted">
                        <span className="tabular">
                          {format(parseISO(m.match_date), 'EEE d MMM', { locale: es })} · {formatTime(m.start_time)}
                        </span>
                        {m.location_name ? ` · ${m.location_name}` : ''}
                      </li>
                    ))}
                    {pendingMatches.length > 4 && (
                      <li className="text-2xs text-fg-muted">y {pendingMatches.length - 4} más</li>
                    )}
                  </ul>

                  <label className="flex items-start gap-2 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cancelPending}
                      onChange={e => setCancelPending(e.target.checked)}
                      className="accent-accent w-4 h-4 mt-0.5"
                    />
                    <span className="text-xs text-fg">
                      Cancelarlos también
                      <span className="block text-2xs text-fg-muted">
                        Si no, quedan vivos y van a seguir pidiendo confirmación a los jugadores.
                      </span>
                    </span>
                  </label>
                </div>
              )}

              <div className="flex gap-2">
                <Button variant="dangerSolid" size="sm" className="flex-1" disabled={finishing} onClick={handleFinishEvent}>
                  {finishing
                    ? 'Finalizando…'
                    : cancelPending && pendingMatches.length > 0
                      ? `Finalizar y cancelar ${pendingMatches.length}`
                      : 'Sí, finalizar'}
                </Button>
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => setConfirmFinish(false)}>
                  Volver
                </Button>
              </div>
            </div>
          )}
        </div>
        )}
      </fieldset>

      <SubmitBar>
        {isFinished ? (
          <Button full size="lg" variant="secondary" onClick={() => navigate(`/events/${id}`)}>
            Volver al evento
          </Button>
        ) : (
          <Button full size="lg" disabled={saving || !eventName.trim()} onClick={handleSave}>
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        )}
      </SubmitBar>
    </div>
  )
}
