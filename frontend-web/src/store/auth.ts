import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { User, UserRole } from '@/types/api'

interface AuthState {
  accessToken: string | null
  refreshToken: string | null
  user: User | null
  activePlotPublicId: string | null
  hasHydrated: boolean
  setSession: (payload: { accessToken: string; refreshToken: string; user: User }) => void
  setTokens: (payload: { accessToken: string; refreshToken: string }) => void
  setUser: (user: User) => void
  setActivePlotPublicId: (publicId: string | null) => void
  clearSession: () => void
  setHasHydrated: (hydrated: boolean) => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    set => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      activePlotPublicId: null,
      hasHydrated: false,
      setSession: ({ accessToken, refreshToken, user }) =>
        set({
          accessToken,
          refreshToken,
          user
        }),
      setTokens: ({ accessToken, refreshToken }) =>
        set({
          accessToken,
          refreshToken
        }),
      setUser: user => set({ user }),
      setActivePlotPublicId: activePlotPublicId => set({ activePlotPublicId }),
      clearSession: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          activePlotPublicId: null
        }),
      setHasHydrated: hasHydrated => set({ hasHydrated })
    }),
    {
      name: 'ecoagro-auth-storage',
      partialize: state => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
        activePlotPublicId: state.activePlotPublicId
      }),
      onRehydrateStorage: () => state => {
        state?.setHasHydrated(true)
      }
    }
  )
)

export function hasRole(user: User | null | undefined, roles: UserRole[]): boolean {
  if (!user?.roles) return false

  return user.roles.some(r => roles.includes(r))
}

export function getDefaultRouteForUser(user: User | null | undefined): string {
  if (!user?.roles?.length) return '/dashboard'
  if (user.roles.includes('super_admin')) return '/admin/mitra'

  if (user.roles.includes('agronomist') || user.roles.includes('company_admin')) {
    return '/mitra/command-center'
  }

  return '/dashboard'
}
