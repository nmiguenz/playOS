import { useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { inputClass, errorClass, labelClass } from '@/components/ui/form'

const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string


export interface LocationValue {
  location_name: string
  location_address: string
  location_lat: number | null
  location_lng: number | null
  place_id: string | null
  /**
   * Solo con `onAddressBlur`. 'pending': la dirección cambió y falta buscarle el
   * nombre. 'typed': lo escribió el usuario, no se pisa.
   */
  name_source?: 'pending' | 'typed'
}

type LocalSuggestion = { kind: 'local'; id: string; name: string; address: string; lat: number; lng: number }
type GoogleSuggestion = { kind: 'google'; placeId: string; mainText: string; secondaryText: string }
type Suggestion = LocalSuggestion | GoogleSuggestion

interface Props {
  value: LocationValue
  onChange: (value: LocationValue) => void
  addressError?: string
  nameLabel?: string
  /**
   * Dentro de una `FormRow` la etiqueta ya la pone la fila: repetirla arriba de
   * cada input deja dos títulos encimados.
   */
  bare?: boolean
  /**
   * Activa el nombre automático: al editar la dirección el nombre queda
   * pendiente, y quien usa el componente lo completa cuando se sale del campo.
   */
  onAddressBlur?: () => void
}

// Sanitiza la entrada para usarla dentro de un filtro PostgREST `.or(...)`
// (las comas y paréntesis rompen la sintaxis del filtro).
function safeFilterText(q: string): string {
  return q.replace(/[%,()]/g, ' ').trim()
}

export function LocationAutocomplete({ value, onChange, addressError, nameLabel = 'Nombre del lugar', bare = false, onAddressBlur }: Props) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  function handleNameChange(name: string) {
    // Borrar el nombre no es elegir uno: si la dirección cambió, se vuelve a buscar.
    const cleared = value.location_lat === null && value.location_address ? 'pending' : undefined
    onChange({
      ...value,
      location_name: name,
      ...(onAddressBlur && { name_source: name.trim() ? 'typed' : cleared }),
    })
    setSuggestions([])

    if (timeout.current) clearTimeout(timeout.current)
    if (name.trim().length < 3) { setShowSuggestions(false); return }

    timeout.current = setTimeout(async () => {
      const safe = safeFilterText(name)
      if (!safe) { setShowSuggestions(false); return }

      // 1) Buscar primero en la base propia (cache-first, sin gastar Google)
      const { data: local } = await supabase
        .from('places')
        .select('*')
        .or(`name.ilike.%${safe}%,address.ilike.%${safe}%`)
        .limit(8)

      if (local && local.length > 0) {
        setSuggestions(local.map((p): LocalSuggestion => ({
          kind: 'local', id: p.id, name: p.name ?? '', address: p.address, lat: p.lat, lng: p.lng,
        })))
        setShowSuggestions(true)
        return
      }

      // 2) Sin coincidencias locales → recién ahí consultar Google
      if (!GOOGLE_KEY) { setShowSuggestions(false); return }
      const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': GOOGLE_KEY },
        body: JSON.stringify({ input: name, languageCode: 'es' }),
      })
      const json = await res.json()
      const items: GoogleSuggestion[] = (json.suggestions ?? []).map(
        (s: { placePrediction: { placeId: string; structuredFormat: { mainText: { text: string }; secondaryText?: { text: string } } } }) => ({
          kind: 'google' as const,
          placeId: s.placePrediction.placeId,
          mainText: s.placePrediction.structuredFormat.mainText.text,
          secondaryText: s.placePrediction.structuredFormat.secondaryText?.text ?? '',
        }),
      )
      setSuggestions(items)
      setShowSuggestions(items.length > 0)
    }, 400)
  }

  async function handleSelect(s: Suggestion) {
    setShowSuggestions(false)
    setSuggestions([])

    if (s.kind === 'local') {
      onChange({
        location_name: s.name,
        location_address: s.address,
        location_lat: s.lat,
        location_lng: s.lng,
        place_id: s.id,
      })
      return
    }

    // Google: revisar cache por place id, sino traer detalle y guardarlo
    const { data: cached } = await supabase
      .from('places')
      .select('*')
      .eq('mapbox_id', s.placeId)
      .maybeSingle()

    if (cached) {
      onChange({
        location_name: s.mainText,
        location_address: cached.address,
        location_lat: cached.lat,
        location_lng: cached.lng,
        place_id: cached.id,
      })
      return
    }

    const res = await fetch(
      `https://places.googleapis.com/v1/places/${s.placeId}?fields=id,displayName,formattedAddress,location`,
      { headers: { 'X-Goog-Api-Key': GOOGLE_KEY } },
    )
    const detail = await res.json()
    const address: string = detail.formattedAddress ?? `${s.mainText}, ${s.secondaryText}`
    const lat: number = detail.location?.latitude ?? 0
    const lng: number = detail.location?.longitude ?? 0

    const { data: inserted } = await supabase
      .from('places')
      .insert({ mapbox_id: s.placeId, name: s.mainText, address, lat, lng })
      .select()
      .single()

    onChange({
      location_name: s.mainText,
      location_address: address,
      location_lat: lat,
      location_lng: lng,
      place_id: inserted?.id ?? null,
    })
  }

  function handleAddressChange(address: string) {
    // Si edita la dirección a mano, se pierden las coordenadas/place_id del lugar elegido
    const next = { ...value, location_address: address, location_lat: null, location_lng: null, place_id: null }
    // El nombre anterior era el de la otra dirección: no puede quedar pegado a esta.
    const renames = onAddressBlur && value.name_source !== 'typed'
    onChange(renames ? { ...next, location_name: '', name_source: 'pending' } : next)
  }

  return (
    <>
      <div className="relative">
        {!bare && (
          <label className={labelClass}>
            {nameLabel} <span className="text-fg-muted">(opcional)</span>
          </label>
        )}
        <div className="relative">
          <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
          <input
            value={value.location_name}
            onChange={(e) => handleNameChange(e.target.value)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
            onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
            placeholder={value.name_source === 'pending' ? 'Se completa con la dirección' : 'Club Atlético, Estadio...'}
            className={`${inputClass} pl-9`}
          />
        </div>

        {showSuggestions && (
          <ul className="absolute z-20 left-0 right-0 mt-1 bg-surface border border-border rounded-xl overflow-hidden shadow-2xl">
            {suggestions.map((s) => (
              <li
                key={s.kind === 'local' ? s.id : s.placeId}
                onMouseDown={() => handleSelect(s)}
                className="px-4 py-3 cursor-pointer hover:bg-surface-2 border-b border-border last:border-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-fg text-sm font-medium truncate">
                    {s.kind === 'local' ? s.name : s.mainText}
                  </p>
                  {s.kind === 'local' && (
                    <span className="shrink-0 text-accent/80 text-[10px] font-medium">guardado</span>
                  )}
                </div>
                <p className="text-fg-muted text-xs mt-0.5 truncate">
                  {s.kind === 'local' ? s.address : s.secondaryText}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        {!bare && <label className={labelClass}>Dirección</label>}
        <input
          value={value.location_address}
          onChange={(e) => handleAddressChange(e.target.value)}
          onBlur={onAddressBlur}
          placeholder="Av. Figueroa Alcorta 7597, Buenos Aires"
          className={inputClass}
        />
        {addressError && <p className={errorClass}>{addressError}</p>}
      </div>
    </>
  )
}
