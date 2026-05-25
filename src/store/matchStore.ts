import { create } from 'zustand'
import type { MatchWithDetails } from '@/types/app.types'

interface MatchState {
  activeMatch: MatchWithDetails | null
  setActiveMatch: (match: MatchWithDetails | null) => void
}

export const useMatchStore = create<MatchState>((set) => ({
  activeMatch: null,
  setActiveMatch: (activeMatch) => set({ activeMatch }),
}))
