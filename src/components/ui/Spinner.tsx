import logoPOS from '@/assets/logoPOS.png'

// Spinner de marca: el logo de PlayOS girando. Usar en toda espera por red/DB.
export function Spinner({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src={logoPOS}
      alt=""
      role="status"
      aria-label="Cargando"
      className={`animate-spin select-none ${className}`}
      style={{ width: size, height: size }}
    />
  )
}

// Spinner centrado a pantalla completa (estados de carga de página).
export function FullScreenSpinner() {
  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <Spinner size={48} />
    </div>
  )
}
