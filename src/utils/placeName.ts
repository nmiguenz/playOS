const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined

export const DEFAULT_VENUE_NAME = 'Cancha de fútbol'

// Tope para las dos consultas juntas: crear el partido espera esta respuesta, y
// un nombre lindo no vale dejar el botón colgado.
const TIMEOUT_MS = 4000
const BIAS_RADIUS_M = 50_000
const NEARBY_RADIUS_M = 80
const SPORT_TYPES = ['athletic_field', 'sports_complex', 'sports_club', 'stadium', 'arena']

export interface LatLng { latitude: number; longitude: number }

interface GooglePlace {
  displayName?: { text: string }
  types?: string[]
  location?: LatLng
}

async function searchPlaces(method: 'searchText' | 'searchNearby', body: object, signal: AbortSignal) {
  const res = await fetch(`https://places.googleapis.com/v1/places:${method}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GOOGLE_KEY!,
      'X-Goog-FieldMask': 'places.displayName,places.types,places.location',
    },
    body: JSON.stringify({ languageCode: 'es', ...body }),
    signal,
  })
  if (!res.ok) throw new Error(`Google Places ${method}: ${res.status}`)
  const json: { places?: GooglePlace[] } = await res.json()
  return json.places ?? []
}

async function lookup(address: string, near: LatLng | null): Promise<string> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const [found] = await searchPlaces('searchText', {
    textQuery: address,
    pageSize: 1,
    // "San Martín 500" existe en cien ciudades: manda la zona del evento.
    ...(near && { locationBias: { circle: { center: near, radius: BIAS_RADIUS_M } } }),
  }, signal)
  if (!found) return DEFAULT_VENUE_NAME

  // Para una calle y altura, Google devuelve la dirección misma como "nombre".
  // Solo cuenta si es un lugar de verdad.
  const isVenue = found.types?.some(t => t === 'establishment' || t === 'point_of_interest')
  if (isVenue && found.displayName) return found.displayName.text
  if (!found.location) return DEFAULT_VENUE_NAME

  // Es una dirección pelada: ver si justo ahí hay una cancha o un club.
  const [venue] = await searchPlaces('searchNearby', {
    maxResultCount: 1,
    rankPreference: 'DISTANCE',
    includedTypes: SPORT_TYPES,
    locationRestriction: { circle: { center: found.location, radius: NEARBY_RADIUS_M } },
  }, signal)
  return venue?.displayName?.text ?? DEFAULT_VENUE_NAME
}

// Salir del campo y tocar "Crear" piden lo mismo casi a la vez: comparten la
// consulta. Las que fallan no quedan guardadas.
const cache = new Map<string, Promise<string>>()

/** Nombre del lugar que hay en una dirección. Nunca falla: cae al genérico. */
export function findPlaceName(address: string, near: LatLng | null): Promise<string> {
  const query = address.trim()
  if (!GOOGLE_KEY || !query) return Promise.resolve(DEFAULT_VENUE_NAME)

  const key = `${query}|${near?.latitude}|${near?.longitude}`
  const cached = cache.get(key)
  if (cached) return cached

  const request = lookup(query, near).catch((err: unknown) => {
    console.warn('No se pudo buscar el nombre de la cancha', err)
    cache.delete(key)
    return DEFAULT_VENUE_NAME
  })
  cache.set(key, request)
  return request
}
