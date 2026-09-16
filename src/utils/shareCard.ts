import archivoUrl from '@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2?url'
import monoUrl from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2?url'
import logoUrl from '@/assets/logoPOS.png'

/**
 * La card del partido terminado, para compartir.
 *
 * Se arma como SVG y se rasteriza en un canvas: cero dependencias. El SVG
 * resuelve el layout (anclas de texto, gradientes, capas) que a mano en canvas
 * 2D serían cien líneas de `measureText`, y el canvas resuelve el PNG que
 * pide la Web Share API.
 *
 * TRES COSAS QUE NO SON OBVIAS Y HAY QUE RESPETAR:
 *
 * 1. La foto NO va dentro del SVG. Un `<image href="https://…">` adentro de un
 *    SVG que se rasteriza en un `<img>` no carga nunca: el SVG queda en modo
 *    "secure static", sin acceso a red. Por eso la foto se baja aparte y se
 *    dibuja en el canvas ANTES de la capa SVG.
 * 2. Las fuentes tampoco se heredan de la página: el SVG rasterizado no ve el
 *    CSS del documento. Van embebidas como `@font-face` base64 adentro del
 *    propio SVG, bajadas recién en el click (no pesan en el bundle).
 * 3. Todo lo que se dibuja entra por `fetch` → `Blob` → `createImageBitmap`,
 *    nunca por `<img crossOrigin>`. Si el bucket no manda CORS, el `<img>`
 *    ensucia el canvas y `toBlob()` tira SecurityError al final de todo; con
 *    `fetch` el fallo es limpio y temprano, y la card sale sin foto.
 *
 * Los colores son los de la placa (`--pos-slab`), que es fija en los dos temas
 * a propósito: la card se mira en Instagram, no adentro de la app, y no tiene
 * por qué cambiar según el tema del que la generó.
 */

export const CARD_W = 1080
export const CARD_H = 1920

/** La placa: la cancha de sintético bajo los reflectores. Ver D-035. */
const SLAB = '#0e3b2a'
const ON_SLAB = '#f2f0eb'
const SLAB_ACCENT = '#57d3a0'
const MUTED = 'rgba(242,240,235,0.62)'

/** Hasta dónde llega la foto (o la banda de pecheras si no hay foto). */
const BANNER_H = 880

export interface ShareCardLine {
  name: string
  detail: string
}

export interface ShareCardData {
  scoreA: number
  scoreB: number
  teamAName: string
  teamBName: string
  bibAColor: string
  bibBColor: string
  winner: 'A' | 'B' | 'draw' | null
  /** "martes 12 de agosto" */
  dateLabel: string
  /** "21:00" */
  timeLabel: string
  venue: string | null
  eventName: string | null
  mvps: ShareCardLine[]
  scorers: ShareCardLine[]
  photoUrl: string | null
}

// --- helpers ---------------------------------------------------------------

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Ancho aproximado de un texto. 0.56em es el avance promedio de Archivo en
 * semibold; el `letter-spacing` suma aparte porque en los títulos espaciados
 * pesa más que la letra misma (a 30px con 3px de tracking son 18 px por
 * carácter, y quedarse con 16.8 desborda la línea sin que nadie lo note).
 *
 * No es exacto y no tiene que serlo: se usa para recortar y para subrayar,
 * donde errar por poco sobra un carácter y no rompe nada.
 */
function measure(s: string, fontSize: number, spacing = 0): number {
  return s.length * (fontSize * 0.56 + spacing)
}

/** Recorta a lo que entra en `maxPx`: el SVG no corta texto solo. */
function fit(s: string, maxPx: number, fontSize: number, spacing = 0): string {
  const max = Math.max(1, Math.floor(maxPx / (fontSize * 0.56 + spacing)))
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`
}

async function toDataUrl(url: string, mime: string): Promise<string | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const buf = new Uint8Array(await res.arrayBuffer())
    // btoa por chunks: con el spread de un array de 35 KB se desborda la pila.
    let bin = ''
    for (let i = 0; i < buf.length; i += 8192) {
      bin += String.fromCharCode(...buf.subarray(i, i + 8192))
    }
    return `data:${mime};base64,${btoa(bin)}`
  } catch {
    return null
  }
}

/** Las fuentes se bajan una vez por sesión: la card se regenera al reintentar. */
let fontCssPromise: Promise<string> | null = null

function fontCss(): Promise<string> {
  fontCssPromise ??= (async () => {
    const [sans, mono] = await Promise.all([
      toDataUrl(archivoUrl, 'font/woff2'),
      toDataUrl(monoUrl, 'font/woff2'),
    ])
    // Sin fuente embebida la card igual sale, con la del sistema.
    return [
      sans && `@font-face{font-family:'CardSans';src:url(${sans}) format('woff2');font-weight:100 900;}`,
      mono && `@font-face{font-family:'CardMono';src:url(${mono}) format('woff2');font-weight:600;}`,
    ].filter(Boolean).join('')
  })()
  return fontCssPromise
}

async function loadBitmap(url: string): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return null
    return await createImageBitmap(await res.blob())
  } catch {
    return null
  }
}

/** Dibuja la imagen tapando el rectángulo, recortando el excedente (object-fit: cover). */
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: ImageBitmap,
  x: number, y: number, w: number, h: number,
) {
  const scale = Math.max(w / img.width, h / img.height)
  const dw = img.width * scale
  const dh = img.height * scale
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

// --- el SVG ----------------------------------------------------------------

function highlightBlock(label: string, lines: ShareCardLine[], x: number, y: number, w: number): string {
  const head = `<text x="${x}" y="${y}" class="label">${escapeXml(label.toUpperCase())}</text>`
  const body = lines.slice(0, 2).map((l, i) => {
    const top = y + 62 + i * 96
    return (
      `<text x="${x}" y="${top}" class="name">${escapeXml(fit(l.name, w, 42))}</text>` +
      `<text x="${x}" y="${top + 42}" class="detail">${escapeXml(fit(l.detail, w, 30))}</text>`
    )
  }).join('')
  return head + body
}

export function buildShareCardSvg(d: ShareCardData, fonts: string): string {
  const hasPhoto = !!d.photoUrl
  // La cancha va en su propio renglón: en una sola línea con la fecha y la
  // hora, un "Polideportivo Municipal San Martín" se come el recorte entero.
  const when = `${d.dateLabel} · ${d.timeLabel}`

  // Los destacados: uno al lado del otro si están los dos, a lo ancho si hay uno.
  const blocks: { label: string; lines: ShareCardLine[] }[] = []
  if (d.scorers.length > 0) {
    blocks.push({ label: d.scorers.length > 1 ? 'Goleadores' : 'Goleador', lines: d.scorers })
  }
  if (d.mvps.length > 0) {
    blocks.push({ label: d.mvps.length > 1 ? 'Figuras' : 'Figura', lines: d.mvps })
  }
  const highlights = blocks.length === 2
    ? highlightBlock(blocks[0].label, blocks[0].lines, 80, 1430, 400) +
      highlightBlock(blocks[1].label, blocks[1].lines, 570, 1430, 430)
    : blocks.length === 1
      ? highlightBlock(blocks[0].label, blocks[0].lines, 80, 1430, 920)
      : ''

  // Los equipos van uno por mitad de card, con la pechera arriba del nombre.
  // En una sola línea los tres elementos (nombre, marcador, nombre) el nombre
  // se queda con 240 px y "Los Negros del Oeste" entra recortado a la mitad.
  const AX = 280, BX = 800, NAME_BOX = 420
  const nameA = fit(d.teamAName, NAME_BOX, 42)
  const nameB = fit(d.teamBName, NAME_BOX, 42)

  // Un partido sin goleador ni figura (el 0 a 0 que nadie votó) dejaba 350 px
  // de placa vacía entre el marcador y la firma. Sin destacados abajo, el
  // bloque baja y queda centrado en su mitad.
  const shift = blocks.length === 0 ? 170 : 0
  const yWhen = 950 + shift
  const yVenue = 996 + shift
  const yBib = 1062 + shift
  const yTeam = 1142 + shift
  const yRule = 1166 + shift
  const yScore = 1345 + shift

  // El ganador se marca con un subrayado, no con color: el color es de la
  // pechera y ya está tomado. Mismo criterio que la pantalla de resultado.
  const underline = (side: 'A' | 'B') => {
    if (d.winner !== side) return ''
    const w = measure(side === 'A' ? nameA : nameB, 42)
    return `<rect x="${(side === 'A' ? AX : BX) - w / 2}" y="${yRule}" width="${w}" height="5" rx="2" fill="${SLAB_ACCENT}"/>`
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
<style>${fonts}
.meta{font-family:'CardSans',ui-sans-serif,system-ui,sans-serif;font-size:30px;font-weight:600;letter-spacing:3px;fill:${MUTED}}
.venue{font-family:'CardSans',ui-sans-serif,system-ui,sans-serif;font-size:28px;font-weight:500;fill:${MUTED}}
.team{font-family:'CardSans',ui-sans-serif,system-ui,sans-serif;font-size:42px;font-weight:600;fill:${ON_SLAB}}
.score{font-family:'CardMono',ui-monospace,monospace;font-size:170px;font-weight:600;fill:${ON_SLAB}}
.label{font-family:'CardSans',ui-sans-serif,system-ui,sans-serif;font-size:26px;font-weight:700;letter-spacing:3px;fill:${SLAB_ACCENT}}
.name{font-family:'CardSans',ui-sans-serif,system-ui,sans-serif;font-size:42px;font-weight:600;fill:${ON_SLAB}}
.detail{font-family:'CardMono',ui-monospace,monospace;font-size:30px;font-weight:600;fill:${MUTED}}
.brand{font-family:'CardSans',ui-sans-serif,system-ui,sans-serif;font-size:40px;font-weight:700;fill:${ON_SLAB}}
.url{font-family:'CardMono',ui-monospace,monospace;font-size:26px;font-weight:600;letter-spacing:1px;fill:${MUTED}}
.event{font-family:'CardSans',ui-sans-serif,system-ui,sans-serif;font-size:30px;font-weight:700;letter-spacing:4px;fill:${ON_SLAB}}
</style>
<defs>
  <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${SLAB}" stop-opacity="0"/>
    <stop offset="0.55" stop-color="${SLAB}" stop-opacity="0.55"/>
    <stop offset="1" stop-color="${SLAB}" stop-opacity="1"/>
  </linearGradient>
  <linearGradient id="top" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#000" stop-opacity="0.45"/>
    <stop offset="1" stop-color="#000" stop-opacity="0"/>
  </linearGradient>
</defs>

${hasPhoto ? '' : `
<rect x="0" y="0" width="${CARD_W}" height="${BANNER_H}" fill="${d.bibAColor}"/>
<path d="M0 ${BANNER_H} L${CARD_W} 0 L${CARD_W} ${BANNER_H} Z" fill="${d.bibBColor}"/>`}

<rect x="0" y="0" width="${CARD_W}" height="260" fill="url(#top)"/>
<rect x="0" y="${BANNER_H - 420}" width="${CARD_W}" height="420" fill="url(#fade)"/>
<rect x="0" y="${BANNER_H}" width="${CARD_W}" height="${CARD_H - BANNER_H}" fill="${SLAB}"/>

${d.eventName ? `<text x="80" y="120" class="event">${escapeXml(fit(d.eventName.toUpperCase(), 920, 30, 4))}</text>` : ''}

<text x="${CARD_W / 2}" y="${yWhen}" text-anchor="middle" class="meta">${escapeXml(fit(when.toUpperCase(), 920, 30, 3))}</text>
${d.venue ? `<text x="${CARD_W / 2}" y="${yVenue}" text-anchor="middle" class="venue">${escapeXml(fit(d.venue, 920, 28))}</text>` : ''}

<circle cx="${AX}" cy="${yBib}" r="22" fill="${d.bibAColor}"/>
<text x="${AX}" y="${yTeam}" text-anchor="middle" class="team">${escapeXml(nameA)}</text>
<circle cx="${BX}" cy="${yBib}" r="22" fill="${d.bibBColor}"/>
<text x="${BX}" y="${yTeam}" text-anchor="middle" class="team">${escapeXml(nameB)}</text>
${underline('A')}${underline('B')}

<!-- El separador es una barra dibujada y no un guion: a 170px el guion de la
     mono cae a la altura de la x, muy por debajo del centro de los dígitos, y
     queda flotando. La barra se ancla al medio exacto y los marcadores se
     apoyan contra ella, así el bloque sigue centrado con cualquier resultado. -->
<text x="500" y="${yScore}" text-anchor="end" class="score">${d.scoreA}</text>
<rect x="516" y="${yScore - 66}" width="48" height="12" rx="6" fill="${MUTED}"/>
<text x="580" y="${yScore}" text-anchor="start" class="score">${d.scoreB}</text>

${highlights}

<rect x="80" y="1700" width="920" height="2" fill="rgba(242,240,235,0.14)"/>
<text x="240" y="1808" class="brand">PlayOS</text>
<text x="240" y="1852" class="url">play-os-flax.vercel.app</text>
</svg>`
}

// --- render ----------------------------------------------------------------

/** Rasteriza la card a PNG. Falla solo si el browser no puede con el canvas. */
export async function renderShareCard(d: ShareCardData): Promise<Blob> {
  const [fonts, photo, logo] = await Promise.all([
    fontCss(),
    d.photoUrl ? loadBitmap(d.photoUrl) : Promise.resolve(null),
    loadBitmap(logoUrl),
  ])

  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo preparar la imagen.')

  ctx.fillStyle = SLAB
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  // La foto va primero y el SVG encima: el gradiente del SVG la funde con la placa.
  if (photo) drawCover(ctx, photo, 0, 0, CARD_W, BANNER_H)

  // `photoUrl` se anula si la bajada falló, para que el SVG dibuje la banda de
  // pecheras en su lugar en vez de dejar el hueco vacío.
  const svg = buildShareCardSvg({ ...d, photoUrl: photo ? d.photoUrl : null }, fonts)
  await drawSvg(ctx, svg)

  if (logo) {
    // El logo es de línea fina sobre claro: sobre la placa desaparece. Va en su
    // chip blanco, que es como se lo ve en el resto de la app.
    const s = 104
    const x = 80, y = 1760
    ctx.fillStyle = '#ffffff'
    // roundRect recién existe desde iOS 16.4: sin el chequeo, un iPhone viejo
    // se lleva puesta la card entera por la esquina redondeada de un logo.
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath()
      ctx.roundRect(x, y, s, s, 24)
      ctx.fill()
    } else {
      ctx.fillRect(x, y, s, s)
    }
    const pad = 12
    const inner = s - pad * 2
    const scale = Math.min(inner / logo.width, inner / logo.height)
    const dw = logo.width * scale, dh = logo.height * scale
    ctx.drawImage(logo, x + (s - dw) / 2, y + (s - dh) / 2, dw, dh)
  }

  const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/png'))
  if (!blob) throw new Error('No se pudo generar la imagen.')
  return blob
}

function drawSvg(ctx: CanvasRenderingContext2D, svg: string): Promise<void> {
  // data: URI y no blob:, que en Safari no siempre resuelve las fuentes
  // embebidas. encodeURIComponent en vez de btoa: los nombres llevan acentos y
  // btoa no admite nada arriba de U+00FF.
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => { ctx.drawImage(img, 0, 0, CARD_W, CARD_H); resolve() }
    img.onerror = () => reject(new Error('No se pudo dibujar la imagen.'))
    img.src = url
  })
}

// --- compartir -------------------------------------------------------------

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled'

/**
 * Compartir donde se pueda, bajar donde no.
 *
 * Compartir archivos es cosa de mobile: en escritorio no hay `canShare` con
 * `files` y la card se baja, que para el caso es lo mismo — el que la comparte
 * está con el teléfono en la mano.
 */
export async function shareOrDownload(blob: Blob, filename: string, text: string): Promise<ShareOutcome> {
  const file = new File([blob], filename, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text })
      return 'shared'
    } catch (e) {
      // Cerrar la hoja de compartir no es un error: no hay que caer a bajarla.
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  // El revoke inmediato le corta la bajada a Safari.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
