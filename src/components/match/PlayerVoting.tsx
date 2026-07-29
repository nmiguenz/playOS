import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { MatchParticipantWithUser } from '@/types/app.types'
import { participantFullName, participantInitials, participantPhoto } from '@/utils/participants'

interface Props {
  matchId: string
  raterId: string
  rateablePlayers: MatchParticipantWithUser[] // confirmed registered, excluding the voter
  existingVotes: Record<string, number> | null // rated_user_id -> rating, or null if not voted yet
  onDone: () => void
  onVoted?: () => void
}

export function PlayerVoting({ matchId, raterId, rateablePlayers, existingVotes, onDone, onVoted }: Props) {
  const [ratings, setRatings] = useState<Record<string, number>>(existingVotes ?? {})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const total = rateablePlayers.length
  const rated = rateablePlayers.filter(p => (ratings[p.user_id!] ?? 0) > 0).length
  const none = rated === 0
  const partial = rated > 0 && rated < total
  const complete = total > 0 && rated === total
  const editing = existingVotes != null

  function setStar(uid: string, star: number) {
    setRatings(prev => ({ ...prev, [uid]: star }))
  }

  function clearVotes() {
    setRatings({})
  }

  async function handleConfirm() {
    if (!complete) return
    setSubmitting(true)
    setError(null)
    // Re-vote = delete the voter's prior rows for this match, then insert the full set
    const del = await supabase.from('player_ratings').delete().eq('match_id', matchId).eq('rater_id', raterId)
    if (del.error) { setError(del.error.message); setSubmitting(false); return }
    const inserts = rateablePlayers.map(p => ({
      match_id: matchId,
      rater_id: raterId,
      rated_user_id: p.user_id!,
      rating: ratings[p.user_id!],
    }))
    const ins = await supabase.from('player_ratings').insert(inserts)
    setSubmitting(false)
    if (ins.error) { setError(ins.error.message); return }
    onVoted?.()
    onDone()
  }

  async function handleSkip() {
    // If they had votes before, omitting now removes them so they stop counting as a voter
    if (editing) {
      setSubmitting(true)
      await supabase.from('player_ratings').delete().eq('match_id', matchId).eq('rater_id', raterId)
      setSubmitting(false)
      onVoted?.()
    }
    onDone()
  }

  if (total === 0) {
    return (
      <div className="space-y-3">
        <p className="text-fg-muted text-sm">No hay otros jugadores para valorar.</p>
        <button onClick={onDone} className="w-full bg-surface-2 hover:bg-surface-2 text-fg text-sm font-semibold rounded-lg py-2.5 transition-colors">
          Volver
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-fg-muted text-sm">
        {editing ? 'Editá tu valoración de cada jugador.' : 'Valorá el desempeño de cada jugador (1 a 5 estrellas).'}
      </p>

      <div className="space-y-2">
        {rateablePlayers.map((p) => {
          const photo = participantPhoto(p)
          return (
            <div key={p.id} className="bg-surface rounded-xl px-4 py-3">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-full overflow-hidden bg-surface-2 flex items-center justify-center shrink-0">
                  {photo
                    ? <img src={photo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    : <span className="text-fg text-[11px] font-bold">{participantInitials(p)}</span>}
                </div>
                <p className="text-fg font-medium text-sm">{participantFullName(p)}</p>
              </div>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => setStar(p.user_id!, star)}
                    className={`text-2xl leading-none transition-opacity ${(ratings[p.user_id!] ?? 0) >= star ? 'opacity-100' : 'opacity-25'}`}
                  >
                    ⭐
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {partial && (
        <div className="bg-yellow-500/10 border border-yellow-500/25 rounded-xl px-4 py-2.5">
          <p className="text-yellow-300 text-sm">Tenés que valorar a <b>todos</b> los jugadores para confirmar. Si querés saltear, primero limpiá los votos.</p>
        </div>
      )}

      {error && <p className="text-red-400 text-sm">{error}</p>}

      <div className="flex gap-3">
        <button
          onClick={handleConfirm}
          disabled={!complete || submitting}
          className="flex-1 bg-accent hover:bg-accent-hover disabled:opacity-40 text-on-accent text-sm font-semibold rounded-lg py-2.5 transition-colors"
        >
          {submitting ? 'Guardando...' : editing ? 'Actualizar votos' : 'Confirmar votos'}
        </button>
        {none && !editing && (
          <button
            onClick={handleSkip}
            disabled={submitting}
            className="flex-1 bg-surface-2 hover:bg-surface-2 text-fg text-sm font-semibold rounded-lg py-2.5 disabled:opacity-50 transition-colors"
          >
            Omitir
          </button>
        )}
        {!none && (
          <button
            onClick={clearVotes}
            disabled={submitting}
            className="flex-1 border border-border hover:border-gray-500 text-fg-muted text-sm font-semibold rounded-lg py-2.5 disabled:opacity-50 transition-colors"
          >
            Limpiar votos
          </button>
        )}
        {none && editing && (
          <button
            onClick={handleSkip}
            disabled={submitting}
            className="flex-1 border border-border hover:border-red-500 text-fg-muted hover:text-red-400 text-sm font-semibold rounded-lg py-2.5 disabled:opacity-50 transition-colors"
          >
            Quitar mis votos
          </button>
        )}
      </div>
    </div>
  )
}
