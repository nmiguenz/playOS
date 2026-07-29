import { useRef, useState } from 'react'
import { Camera, X, Trophy, MoveVertical, MoreVertical } from 'lucide-react'
import { supabase } from '@/lib/supabase'

interface Props {
  matchId: string
  photoUrl: string | null
  photoPos: number | null
  winnerLabel: string
  // Sin foto: cualquier confirmado puede subir. Con foto: el menú (editar) solo lo ve un admin.
  canUpload: boolean
  isAdmin: boolean
  onChange: (patch: { winner_photo_url?: string; winner_photo_pos?: number }) => void
}

export function WinnerPhoto({ matchId, photoUrl, photoPos, winnerLabel, canUpload, isAdmin, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [editingPos, setEditingPos] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [savingPos, setSavingPos] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pos, setPos] = useState(photoPos ?? 50)
  const [savedPos, setSavedPos] = useState(photoPos ?? 50)
  const [justUploaded, setJustUploaded] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true); setError(null); setMenuOpen(false)
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = `match-winners/${matchId}.${ext}`
    const { error: upErr } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true, contentType: file.type })
    if (upErr) { setError(`No se pudo subir la foto: ${upErr.message}`); setUploading(false); return }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const url = `${data.publicUrl}?t=${Date.now()}`
    const { error: dbErr } = await supabase.rpc('set_winner_photo', { p_match_id: matchId, p_url: url, p_pos: 50 })
    setUploading(false)
    if (dbErr) { setError('No se pudo guardar la foto.'); return }
    setPos(50); setSavedPos(50); setJustUploaded(true); setConfirmed(false)
    setEditingPos(true) // recién subida: que el que la subió acomode la posición
    onChange({ winner_photo_url: url, winner_photo_pos: 50 })
  }

  async function handleSavePos() {
    setSavingPos(true); setError(null)
    const { error: err } = await supabase.rpc('set_winner_photo', { p_match_id: matchId, p_url: null, p_pos: pos })
    setSavingPos(false)
    if (err) { setError('No se pudo guardar la posición.'); return }
    setSavedPos(pos)
    onChange({ winner_photo_pos: pos })
    setEditingPos(false) // al guardar se oculta la barra
    if (!isAdmin) setConfirmed(true) // primera instancia confirmada: en adelante solo admin
  }

  // ¿Puede acomodar la posición ahora? Admin siempre; o el que recién subió (primera instancia).
  const canEditPos = isAdmin || (justUploaded && !confirmed)

  return (
    <div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} className="hidden" />

      {photoUrl ? (
        <>
          <div className="relative w-full aspect-[16/7] overflow-hidden bg-surface">
            <button onClick={() => setOpen(true)} className="block w-full h-full">
              <img
                src={photoUrl}
                alt="Equipo ganador"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                style={{ objectPosition: `center ${pos}%` }}
              />
            </button>
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 py-2.5 flex items-center gap-2 pointer-events-none">
              <Trophy size={16} className="text-yellow-400 shrink-0" />
              {/* Sobre el degradado negro de la foto, siempre blanco. */}
              <span className="text-white text-sm font-bold truncate">{winnerLabel}</span>
            </div>

            {/* Menú (solo admin): modificar posición / cambiar foto */}
            {isAdmin && (
              <div className="absolute top-2 right-2">
                <button
                  onClick={() => setMenuOpen(v => !v)}
                  aria-label="Opciones de la foto"
                  className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors"
                >
                  <MoreVertical size={18} />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-1 w-44 bg-surface border border-border rounded-xl shadow-2xl overflow-hidden z-10">
                    <button
                      onClick={() => { setEditingPos(true); setMenuOpen(false) }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-200 hover:bg-surface-2 transition-colors"
                    >
                      Modificar posición
                    </button>
                    <button
                      onClick={() => fileRef.current?.click()}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-200 hover:bg-surface-2 border-t border-border transition-colors"
                    >
                      Cambiar foto
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Barra de posición: solo mientras se está editando */}
          {editingPos && canEditPos && (
            <div className="px-4 mt-2 space-y-2">
              <div className="flex items-center gap-2">
                <MoveVertical size={14} className="text-fg-muted shrink-0" />
                <input
                  type="range" min={0} max={100} value={pos}
                  onChange={e => setPos(Number(e.target.value))}
                  className="w-full accent-yellow-400"
                  aria-label="Ajustar posición de la foto"
                />
              </div>
              <button
                onClick={handleSavePos}
                disabled={savingPos || pos === savedPos}
                className="w-full bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-300 disabled:opacity-40 rounded-lg py-2 text-xs font-semibold transition-colors"
              >
                {savingPos ? 'Guardando...' : 'Guardar posición'}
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
          <p className="text-fg-muted text-xs text-center">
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
