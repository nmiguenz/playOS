import { create } from 'zustand'
import type { Session } from '@supabase/supabase-js'
import type { UserProfile } from '@/types/app.types'

interface AuthState {
  session: Session | null
  userProfile: UserProfile | null
  loading: boolean
  setSession: (session: Session | null) => void
  setUserProfile: (profile: UserProfile | null) => void
  setLoading: (loading: boolean) => void
  clear: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  userProfile: null,
  loading: true,
  setSession: (session) => set({ session }),
  setUserProfile: (userProfile) => set({ userProfile }),
  setLoading: (loading) => set({ loading }),
  clear: () => set({ session: null, userProfile: null, loading: false }),
}))
