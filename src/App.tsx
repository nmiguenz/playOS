import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import { BottomNav } from '@/components/layout/BottomNav'

import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage'
import { CompleteProfilePage } from '@/pages/auth/CompleteProfilePage'
import { HomePage } from '@/pages/home/HomePage'
import { CreateMatchPage } from '@/pages/match/CreateMatchPage'
import { MatchDetailPage } from '@/pages/match/MatchDetailPage'
import { EditMatchPage } from '@/pages/match/EditMatchPage'
import { LiveMatchPage } from '@/pages/match/LiveMatchPage'
import { FinalizeMatchPage } from '@/pages/match/FinalizeMatchPage'
import { CreateEventPage } from '@/pages/event/CreateEventPage'
import { EventDetailPage } from '@/pages/event/EventDetailPage'
import { EventHistoryPage } from '@/pages/event/EventHistoryPage'
import { EditEventPage } from '@/pages/event/EditEventPage'
import { InvitePage } from '@/pages/invite/InvitePage'
import { VeedorPage } from '@/pages/veedor/VeedorPage'
import { ProfilePage } from '@/pages/profile/ProfilePage'
import { ProfileHistoryPage } from '@/pages/profile/ProfileHistoryPage'

function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-950 text-white pb-16">
      {children}
      <BottomNav />
    </div>
  )
}

export default function App() {
  const { setSession, setUserProfile, setLoading } = useAuthStore()

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session)
      if (event === 'SIGNED_IN') {
        // Marca para que el Home muestre el modal de instalación PWA al entrar.
        sessionStorage.setItem('justLoggedIn', '1')
      }
      if (!session) {
        setUserProfile(null)
        setLoading(false)
        return
      }
      // Defer the DB call: awaiting other supabase calls *inside* this callback
      // holds the auth lock and can deadlock later auth calls (e.g. updateUser on reset).
      setTimeout(async () => {
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle()
        setUserProfile(data)
        setLoading(false)
      }, 0)
    })

    return () => subscription.unsubscribe()
  }, [setSession, setUserProfile, setLoading])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/complete-profile" element={<CompleteProfilePage />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route path="/veedor/:token" element={<VeedorPage />} />

        <Route path="/" element={<ProtectedRoute><AppLayout><HomePage /></AppLayout></ProtectedRoute>} />
        <Route path="/matches/new" element={<ProtectedRoute><AppLayout><CreateMatchPage /></AppLayout></ProtectedRoute>} />
        <Route path="/matches/:id" element={<ProtectedRoute><AppLayout><MatchDetailPage /></AppLayout></ProtectedRoute>} />
        <Route path="/matches/:id/edit" element={<ProtectedRoute><AppLayout><EditMatchPage /></AppLayout></ProtectedRoute>} />
        <Route path="/matches/:id/live" element={<ProtectedRoute><AppLayout><LiveMatchPage /></AppLayout></ProtectedRoute>} />
        <Route path="/matches/:id/finalize" element={<ProtectedRoute><AppLayout><FinalizeMatchPage /></AppLayout></ProtectedRoute>} />
        <Route path="/events/new" element={<ProtectedRoute><AppLayout><CreateEventPage /></AppLayout></ProtectedRoute>} />
        <Route path="/events/:id" element={<ProtectedRoute><AppLayout><EventDetailPage /></AppLayout></ProtectedRoute>} />
        <Route path="/events/:id/history" element={<ProtectedRoute><AppLayout><EventHistoryPage /></AppLayout></ProtectedRoute>} />
        <Route path="/events/:id/edit" element={<ProtectedRoute><AppLayout><EditEventPage /></AppLayout></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><AppLayout><ProfilePage /></AppLayout></ProtectedRoute>} />
        <Route path="/profile/history" element={<ProtectedRoute><AppLayout><ProfileHistoryPage /></AppLayout></ProtectedRoute>} />
        <Route path="/profile/:username" element={<ProtectedRoute><AppLayout><ProfilePage /></AppLayout></ProtectedRoute>} />
        <Route path="/profile/:username/history" element={<ProtectedRoute><AppLayout><ProfileHistoryPage /></AppLayout></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
