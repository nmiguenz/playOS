import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { USER_COLUMNS } from '@/lib/userColumns'
import { useAuthStore } from '@/store/authStore'
import { useThemeStore } from '@/store/themeStore'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import { AppLayout } from '@/components/layout/AppLayout'

import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage'
import { CompleteProfilePage } from '@/pages/auth/CompleteProfilePage'
import { HomePage } from '@/pages/home/HomePage'
import { CalendarPage } from '@/pages/calendar/CalendarPage'
import { EventsPage } from '@/pages/event/EventsPage'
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

export default function App() {
  const { setSession, setUserProfile, setLoading } = useAuthStore()
  const initTheme = useThemeStore(s => s.init)

  // El tema ya lo aplicó el script inline de index.html; acá solo se engancha
  // el listener para cuando el sistema cambia de claro a oscuro en caliente.
  useEffect(() => initTheme(), [initTheme])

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
          .select(USER_COLUMNS)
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

        <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route path="/" element={<HomePage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/matches/new" element={<CreateMatchPage />} />
          <Route path="/matches/:id" element={<MatchDetailPage />} />
          <Route path="/matches/:id/edit" element={<EditMatchPage />} />
          <Route path="/matches/:id/live" element={<LiveMatchPage />} />
          <Route path="/matches/:id/finalize" element={<FinalizeMatchPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/new" element={<CreateEventPage />} />
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/events/:id/history" element={<EventHistoryPage />} />
          <Route path="/events/:id/edit" element={<EditEventPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/profile/history" element={<ProfileHistoryPage />} />
          <Route path="/profile/:username" element={<ProfilePage />} />
          <Route path="/profile/:username/history" element={<ProfileHistoryPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
