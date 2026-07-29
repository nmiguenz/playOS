import { useState } from 'react'
import { Info, X } from 'lucide-react'

// Botón (i) + modal que explica la prioridad de asistencia y los estados.
export function AttendanceInfoButton({ cutoffHours = 6 }: { cutoffHours?: number }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Cómo funciona la prioridad"
        className="shrink-0 w-5 h-5 rounded-full bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 flex items-center justify-center transition-colors"
      >
        <Info size={13} />
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-end sm:items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md bg-surface border border-border rounded-2xl p-5 space-y-3 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-fg font-semibold">Prioridad y lista de espera</h3>
              <button onClick={() => setOpen(false)} className="text-fg-muted hover:text-fg transition-colors"><X size={18} /></button>
            </div>

            <p className="text-fg text-sm">
              Cuando se anotan más jugadores que cupos, los lugares se reparten por <b>prioridad de asistencia</b>:
              juegan primero los de mayor puntaje.
            </p>

            <div className="bg-surface-2 border border-border rounded-xl p-3 space-y-1.5 text-sm text-fg">
              <p>El puntaje es un <b>promedio de asistencia ajustado</b> (0 a 1): cuántas veces jugaste sobre las que te comprometiste, suavizado para los de pocos partidos.</p>
              <p>Un jugador <b>nuevo</b> arranca en <b>0.50</b> (en el medio), no como el último.</p>
              <p>Jugar seguido sube tu puntaje; faltar lo baja.</p>
            </div>

            <div className="space-y-1.5 text-sm">
              <p><span className="text-accent font-semibold">Confirmado</span> <span className="text-fg-muted">— tenés lugar y vas a jugar.</span></p>
              <p><span className="text-yellow-400 font-semibold">Invitado</span> <span className="text-fg-muted">— tenés prioridad para entrar; confirmá para asegurar tu lugar.</span></p>
              <p><span className="text-team-b font-semibold">En espera</span> <span className="text-fg-muted">— entrás si se libera un cupo: sube el de mayor prioridad.</span></p>
            </div>

            <p className="text-fg-muted text-sm">
              Se espera a los invitados hasta <b>{cutoffHours} h antes</b> del partido. Pasado ese plazo,
              los invitados que no confirmaron liberan su lugar y entran los de la lista de espera por prioridad.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
