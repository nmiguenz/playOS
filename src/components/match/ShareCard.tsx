import { useEffect, useRef, useState } from 'react'
import { Share2, Download } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Spinner } from '@/components/ui/Spinner'
import { renderShareCard, shareOrDownload, type ShareCardData } from '@/utils/shareCard'

interface Props {
  data: ShareCardData
  /** Nombre del archivo que se comparte o se baja. */
  filename: string
  /** El texto que viaja con la imagen en WhatsApp o Twitter. */
  shareText: string
}

type State =
  | { status: 'idle' }
  | { status: 'rendering' }
  | { status: 'ready'; blob: Blob; url: string; canShare: boolean }
  | { status: 'error'; message: string }

/**
 * "Compartir resumen": arma la card del partido y la muestra antes de mandarla.
 *
 * La vista previa no es un lujo. La card sale de la app hacia una story y lleva
 * nombres de gente: el que la comparte tiene que ver qué está compartiendo. Y
 * en escritorio, donde no se puede compartir archivos, la previa es lo único
 * que muestra el resultado antes de bajarlo.
 */
export function ShareCard({ data, filename, shareText }: Props) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<State>({ status: 'idle' })
  const [note, setNote] = useState<string | null>(null)
  // El object URL de la previa, para revocarlo sin depender del render.
  const urlRef = useRef<string | null>(null)

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current) }, [])

  function release() {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
  }

  function close() {
    setOpen(false)
    release()
    setState({ status: 'idle' })
    setNote(null)
  }

  // El render arranca en el click y no en un efecto: la card pesa y no tiene
  // por qué generarse sola en cada partido terminado que alguien abra.
  async function handleOpen() {
    setOpen(true)
    setNote(null)
    setState({ status: 'rendering' })
    try {
      const blob = await renderShareCard(data)
      const url = URL.createObjectURL(blob)
      release()
      urlRef.current = url
      const file = new File([blob], filename, { type: 'image/png' })
      setState({ status: 'ready', blob, url, canShare: navigator.canShare?.({ files: [file] }) ?? false })
    } catch (e) {
      setState({ status: 'error', message: e instanceof Error ? e.message : 'No se pudo armar la card.' })
    }
  }

  async function handleShare() {
    if (state.status !== 'ready') return
    const outcome = await shareOrDownload(state.blob, filename, shareText)
    if (outcome === 'shared') close()
    else if (outcome === 'downloaded') setNote('Se guardó la imagen en tus descargas.')
  }

  return (
    <>
      <Button variant="secondary" full onClick={handleOpen}>
        <Share2 size={16} />
        Compartir resumen
      </Button>

      <Sheet open={open} onClose={close} title="Compartir el partido">
        {/* La previa va sobre negro y en 9:16: así se ve como va a quedar en una
            story, que es el formato para el que está hecha. */}
        <div className="rounded-card bg-black overflow-hidden">
          <div className="relative mx-auto aspect-[9/16] max-h-[52dvh]">
            {state.status === 'ready' ? (
              <img
                src={state.url}
                alt="Vista previa de la card del partido"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="absolute inset-0 grid place-items-center p-6 text-center">
                {state.status === 'error'
                  ? <p className="text-live text-sm">{state.message}</p>
                  : <Spinner />}
              </div>
            )}
          </div>
        </div>

        {note && <p className="text-fg-muted text-xs text-center">{note}</p>}

        <div className="flex gap-2">
          <Button
            full
            disabled={state.status === 'rendering'}
            onClick={state.status === 'error' ? handleOpen : handleShare}
          >
            {state.status === 'ready' && !state.canShare && <Download size={16} />}
            {state.status === 'ready' && state.canShare && <Share2 size={16} />}
            {state.status === 'error'
              ? 'Reintentar'
              : state.status === 'ready' && !state.canShare ? 'Descargar' : 'Compartir'}
          </Button>
        </div>

        <p className="text-fg-muted text-2xs text-center leading-snug">
          La card lleva el resultado, la figura y los goleadores del partido.
        </p>
      </Sheet>
    </>
  )
}
