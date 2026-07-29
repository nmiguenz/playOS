import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { Spinner } from '@/components/ui/Spinner'

interface Props {
  children: React.ReactNode
}

export function ProtectedRoute({ children }: Props) {
  const { session, userProfile, loading } = useAuthStore()
  const location = useLocation()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <Spinner size={32} />
      </div>
    )
  }

  if (!session) {
    // Se preserva el destino: al volver de login, LoginPage lee ?redirect=
    // y devuelve al usuario donde estaba.
    const target = location.pathname + location.search
    const redirect = target && target !== '/' ? `?redirect=${encodeURIComponent(target)}` : ''
    return <Navigate to={`/login${redirect}`} replace />
  }

  // Authenticated (e.g. via Google) but no profile row yet → finish onboarding
  if (!userProfile) {
    return <Navigate to="/complete-profile" replace />
  }

  return <>{children}</>
}
