import { X } from 'lucide-react'
import logoPOS from '@/assets/logoPOS.png'

interface Props {
  onClose: () => void
  onDismiss: () => void
}

// Modal con instrucciones para instalar la PWA en Android e iPhone.
// Se muestra al inicio luego de loguearse (controlado por HomePage).
export function PWAInstallModal({ onClose, onDismiss }: Props) {
  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-gray-900 border border-white/10 rounded-2xl p-5 space-y-4 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src={logoPOS} alt="" className="w-10 h-10 object-contain shrink-0" />
            <h3 className="text-white font-semibold">Instalá PlayOS en tu celular</h3>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="text-gray-500 hover:text-white transition-colors">
            <X size={18} />
          </button>
        </div>

        <p className="text-gray-400 text-sm">
          Tenés PlayOS como una app más en tu pantalla de inicio, con acceso directo y pantalla completa.
        </p>

        <div className="space-y-3">
          <div className="bg-white/4 border border-white/8 rounded-xl p-3">
            <p className="text-emerald-400 text-xs font-semibold uppercase tracking-wide mb-1.5">Android (Chrome)</p>
            <ol className="text-gray-300 text-sm space-y-1 list-decimal list-inside marker:text-gray-500">
              <li>Abrí el menú <b>⋮</b> arriba a la derecha.</li>
              <li>Tocá <b>"Instalar app"</b> o <b>"Agregar a la pantalla principal"</b>.</li>
              <li>Confirmá → queda como ícono en la home.</li>
            </ol>
          </div>

          <div className="bg-white/4 border border-white/8 rounded-xl p-3">
            <p className="text-emerald-400 text-xs font-semibold uppercase tracking-wide mb-1.5">iPhone (Safari)</p>
            <ol className="text-gray-300 text-sm space-y-1 list-decimal list-inside marker:text-gray-500">
              <li>Abrí PlayOS en <b>Safari</b> (no Chrome).</li>
              <li>Tocá <b>Compartir</b> (cuadradito con flecha hacia arriba).</li>
              <li>Elegí <b>"Agregar a pantalla de inicio"</b> → "Agregar".</li>
            </ol>
          </div>
        </div>

        <p className="text-gray-500 text-[11px] leading-snug">
          Si más adelante querés volver a ver este aviso, borrá los datos del sitio en tu navegador.
        </p>

        <div className="flex flex-col gap-2 pt-1">
          <button
            onClick={onClose}
            className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-white font-semibold rounded-xl py-3 transition-all"
          >
            Cerrar
          </button>
          <button
            onClick={onDismiss}
            className="w-full text-gray-500 hover:text-gray-300 text-sm py-2 transition-colors"
          >
            No volver a mostrar
          </button>
        </div>
      </div>
    </div>
  )
}
