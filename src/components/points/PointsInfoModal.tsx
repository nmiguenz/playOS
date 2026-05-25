import { useState } from 'react'
import { Info, X } from 'lucide-react'

const RULES: { label: string; pts: string; positive: boolean }[] = [
  { label: 'Jugar (asistir y jugar el partido)', pts: '+3', positive: true },
  { label: 'Ganar el partido', pts: '+2', positive: true },
  { label: 'Empatar', pts: '+1', positive: true },
  { label: 'Ser goleador del partido (empate de goles → todos suman)', pts: '+1', positive: true },
  { label: 'Ser el MVP (mejor valorado)', pts: '+1', positive: true },
  { label: 'No presentarse estando confirmado', pts: '−3', positive: false },
  { label: 'Cancelar con menos de 12 h', pts: '−2', positive: false },
]

export function PointsInfoButton() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Cómo funcionan los puntos"
        className="shrink-0 w-5 h-5 rounded-full bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 flex items-center justify-center transition-colors"
      >
        <Info size={13} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] bg-black/70 flex items-end sm:items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md bg-gray-900 border border-white/10 rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-white font-semibold">Sistema de puntos</h3>
              <button onClick={() => setOpen(false)} className="text-gray-500 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>

            <p className="text-gray-400 text-sm">
              El puntaje premia sobre todo la asistencia y el compromiso. Por cada partido finalizado:
            </p>

            <ul className="space-y-1.5">
              {RULES.map(r => (
                <li key={r.label} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-gray-300">{r.label}</span>
                  <span className={`font-bold shrink-0 ${r.positive ? 'text-emerald-400' : 'text-red-400'}`}>{r.pts}</span>
                </li>
              ))}
            </ul>

            <p className="text-gray-500 text-xs">
              Estos puntos arman la tabla del evento. Además, se acumulan a nivel global en tu perfil para un futuro ranking.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
