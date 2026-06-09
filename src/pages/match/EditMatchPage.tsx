import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import { LocationAutocomplete, type LocationValue } from '@/components/location/LocationAutocomplete'
import { Spinner } from '@/components/ui/Spinner'
import type { Database } from '@/types/database.types'

type Match = Database['public']['Tables']['matches']['Row']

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
  const [cutoffHours, setCutoffHours] = useState<number | ''>(6)

  const [location, setLocation] = useState<LocationValue>({
    location_name: '', location_address: '', location_lat: null, location_lng: null, place_id: null,
  })

  useEffect(() => {
    if (!id) return
    supabase.from('matches').select('*').eq('id', id).single().then(({ data }) => {
      if (!data) { setLoading(false); return }
      if (data.created_by !== session?.user.id) { navigate(`/matches/${id}`, { replace: true }); return }
      setMatch(data)
      setMatchDate(data.match_date)
      setStartTime(data.start_time?.slice(0, 5) ?? '')
      setDuration(data.estimated_duration_minutes)
      setCutoffHours(data.confirm_cutoff_hours ?? 6)
      setLocation({
        location_name: data.location_name ?? '',
        location_address: data.location_address ?? '',
        location_lat: data.location_lat ?? null,
        location_lng: data.location_lng ?? null,
        place_id: data.place_id ?? null,
      })
      setLoading(false)
    })
  }, [id, session?.user.id, navigate])

  async function handleSave() {
    if (!id || !matchDate || !startTime || !location.location_address.trim() || typeof duration !== 'number') {
      setServerError('Completá fecha, hora, duración y dirección.')
      return
    }
    setSaving(true)
    setServerError(null)
    const { error } = await supabase.from('matches').update({
      match_date: matchDate,
      start_time: startTime,
      estimated_duration_minutes: duration,
      location_name: location.location_name || null,
      location_address: location.location_address,
      location_lat: location.location_lat,
      location_lng: location.location_lng,
      place_id: location.place_id,
      confirm_cutoff_hours: typeof cutoffHours === 'number' ? cutoffHours : 6,
    }).eq('id', id)

    if (error) setServerError(error.message)
    else navigate(`/matches/${id}`)
    setSaving(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Spinner size={32} />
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

        <div>
          <label className="block text-gray-500 text-xs mb-1.5 px-1">Horas de espera para invitados</label>
          <input
            type="number" min={0} max={72}
            value={cutoffHours}
            onChange={e => setCutoffHours(e.target.value === '' ? '' : Number(e.target.value))}
            className={inputClass}
          />
          <p className="text-gray-600 text-[11px] mt-1 px-1">Hasta cuántas horas antes se espera a los invitados; después entran los de la lista de espera.</p>
        </div>

        <LocationAutocomplete value={location} onChange={setLocation} />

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
