import { Outlet, useLocation } from 'react-router-dom'
import { BottomNav } from '@/components/layout/BottomNav'

// Rutas inmersivas: el partido en vivo ocupa la pantalla entera y no debería
// competir con la barra de navegación.
const IMMERSIVE = [/^\/matches\/[^/]+\/live$/]

export function AppLayout() {
  const { pathname } = useLocation()
  const immersive = IMMERSIVE.some(re => re.test(pathname))

  return (
    <div className={`min-h-screen bg-canvas text-fg ${immersive ? '' : 'pb-[calc(4rem+env(safe-area-inset-bottom))]'}`}>
      <Outlet />
      {!immersive && <BottomNav />}
    </div>
  )
}
