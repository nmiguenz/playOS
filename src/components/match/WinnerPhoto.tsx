import { useRef, useState } from 'react'
import { Camera, X, Trophy, MoveVertical } from 'lucide-react'
import { supabase } from '@/lib/supabase'

interface Props {
  matchId: string
  photoUrl: string | null
  photoPos: number | null
  winnerLabel: string
  // Sin foto: cualquier confirmado puede subir. Con foto: solo admin reemplaza/ajusta.
  canUpload: boolean
  canReplace: boolean
  onChange: (patch: { winner_photo_url?: string; winner_photo_pos?: number }) => void
}

export function WinnerPhoto({ matchId, photoUrl, photoPos, winnerLabel, canUpload, canReplace, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pos, setPos] = useState(photoPos ?? 50)
  const [justUploaded, setJustUploaded] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const posTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true); setError(null)
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = `match-winners/${matchId}.${ext}`
    const { error: upErr } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true, contentType: file.type })
    if (upErr) { setError(`No se pudo subir la foto: ${upErr.message}`); setUploading(false); return }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const url = `${data.publicUrl}?t=${Date.now()}`
    const { error: dbErr } = await supabase.from('matches').update({ winner_photo_url: url, winner_photo_pos: 50 }).eq('id', matchId)
    setUploading(false)
    if (dbErr) { setError('No se pudo guardar la foto.'); return }
    setPos(50)
    setJustUploaded(true)
    onChange({ winner_photo_url: url, winner_photo_pos: 50 })
  }

  function handlePos(value: number) {
    setPos(value)
    onChange({ winner_photo_pos: value })
    if (posTimer.current) clearTimeout(posTimer.current)
    posTimer.current = setTimeout(() => {
      supabase.from('matches').update({ winner_photo_pos: value }).eq('id', matchId)
    }, 400)
  }

  const canAdjust = !!photoUrl && (canReplace || justUploaded)

  return (
    <div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} className="hidden" />

      {photoUrl ? (
        <>
          <button
            onClick={() => setOpen(true)}
            className="relative w-full aspect-[16/7] overflow-hidden block bg-gray-900"
          >
            <img
              src={photoUrl}
              alt="Equipo ganador"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              style={{ objectPosition: `center ${pos}%` }}
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 py-2.5 flex items-center gap-2">
              <Trophy size={16} className="text-yellow-400 shrink-0" />
              <span className="text-white text-sm font-bold truncate">{winnerLabel}</span>
            </div>
          </button>

          {canAdjust && (
            <div className="px-4 mt-2 space-y-2">
              <div className="flex items-center gap-2">
                <MoveVertical size={14} className="text-gray-500 shrink-0" />
                <input
                  type="range" min={0} max={100} value={pos}
                  onChange={e => handlePos(Number(e.target.value))}
                  className="w-full accent-yellow-400"
                  aria-label="Ajustar posición de la foto"
                />
              </div>
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="w-full text-gray-500 hover:text-yellow-400 disabled:opacity-50 text-xs font-medium transition-colors"
              >
                {uploading ? 'Subiendo...' : 'Cambiar foto'}
              </button>
            </div>
          )}
        </>
      ) : canUpload ? (
        <div className="px-4 space-y-1.5">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="w-full border border-dashed border-yellow-500/40 text-yellow-300 hover:bg-yellow-500/10 disabled:opacity-50 rounded-xl py-4 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Camera size={16} /> {uploading ? 'Subiendo...' : 'Subir foto del equipo ganador'}
          </button>
          <p className="text-gray-500 text-xs text-center">
            Mejor una foto <b>horizontal</b> (apaisada), tipo banner — relación ~16:7. Formatos: JPG, PNG o WEBP. Después podés ajustar qué parte se ve.
          </p>
        </div>
      ) : null}

      {error && <p className="text-red-400 text-xs text-center mt-1 px-4">{error}</p>}

      {/* Modal con la foto ampliada */}
      {open && photoUrl && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <button
            onClick={() => setOpen(false)}
            className="absolute top-4 right-4 text-white/80 hover:text-white transition-colors"
          >
            <X size={26} />
          </button>
          <img
            src={photoUrl}
            alt="Equipo ganador"
            referrerPolicy="no-referrer"
            onClick={e => e.stopPropagation()}
            className="max-w-full max-h-[85vh] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  )
}
