"use client"

import { create } from "zustand"
import { persist } from "zustand/middleware"
import { decodeJwt, JwtPayload } from "@/types/auth-rbac"

export interface User {
  id: number
  username: string
  email: string
  firstName: string | null
  lastName: string | null
  avatar: string | null
  roles: string[]
  permissions: string[]
  role: string
  adminRole?: string | null
  admin_role?: string | null
  dob: string | null
  sex: string | boolean | null
  createdAt: string
  instructorStatus?: string | null
  rejectionReason?: string | null
  canResubmit?: boolean
  resubmitAvailableAt?: string | null
}

interface AuthState {
  accessToken: string | null
  user: User | null
  roles: string[]
  permissions: string[]
  _hasHydrated: boolean
  isLoggingOut: boolean
  setHasHydrated: (state: boolean) => void
  setToken: (token: string) => void
  setUser: (user: User) => void
  clearAuth: () => void
  logout: () => Promise<void>
  initializeFromCookie: () => void
  hasRole: (role: string) => boolean
  hasAnyRole: (roles: string[]) => boolean
  hasPermission: (permission: string) => boolean
  hasAnyPermission: (permissions: string[]) => boolean
}

// Helper function to get auth token from cookies
export function getAuthTokenFromCookie(): string | null {
  if (typeof document === "undefined") return null
  
  const cookies = document.cookie.split(";")
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split("=")
    if (name === "auth_token" && value) {
      return decodeURIComponent(value)
    }
  }
  return null
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      user: null,
      roles: [],
      permissions: [],
      _hasHydrated: false,
      isLoggingOut: false,
      setHasHydrated: (state) => set({ _hasHydrated: state }),
      setToken: (token) => {
        const decoded = decodeJwt<JwtPayload>(token)
        const tokenRoles = Array.isArray(decoded?.roles) ? decoded.roles : []
        if (typeof document !== "undefined") {
          document.cookie = `auth_token=${encodeURIComponent(token)}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`
        }
        set((state) => ({
          accessToken: token,
          isLoggingOut: false,
          roles: tokenRoles.length > 0 ? tokenRoles : state.roles,
        }))
      },
      setUser: (user) => {
        const userRoles = Array.isArray(user.roles) && user.roles.length > 0
          ? user.roles
          : (user.role ? [user.role] : [])
        const userPermissions = Array.isArray(user.permissions) ? user.permissions : []
        const primaryRole = userRoles[0] || user.role || "STUDENT"
        const primaryAdminRole = user.adminRole || (userRoles.includes("ADMIN") ? userRoles.find((r) => r !== "ADMIN") : null)

        set({
          user: {
            ...user,
            roles: userRoles,
            permissions: userPermissions,
            role: user.role || primaryRole,
            adminRole: primaryAdminRole,
          },
          roles: userRoles,
          permissions: userPermissions,
          isLoggingOut: false,
        })
      },
      clearAuth: () => {
        if (typeof document !== "undefined") {
          document.cookie = "auth_token=; path=/; max-age=0; SameSite=Lax"
          fetch("/api/auth/clear-cookie", { method: "POST" }).catch(() => {})
        }
        set({
          accessToken: null,
          user: null,
          roles: [],
          permissions: [],
          isLoggingOut: true,
        })
      },
      logout: async () => {
        try {
          const { api } = await import("@/lib/axios")
          await api.post("/auth/logout")
        } catch (err) {
          console.warn("Logout request error:", err)
        } finally {
          if (typeof window !== "undefined") {
            await fetch("/api/auth/clear-cookie", { method: "POST" }).catch(() => {})
          }
          get().clearAuth()
        }
      },
      initializeFromCookie: () => {
        const token = getAuthTokenFromCookie()
        if (token) {
          const decoded = decodeJwt<JwtPayload>(token)
          const tokenRoles = Array.isArray(decoded?.roles) ? decoded.roles : []
          set((state) => ({
            accessToken: token,
            roles: tokenRoles.length > 0 ? tokenRoles : state.roles,
          }))
        }
      },
      hasRole: (role) => {
        const state = get()
        return state.roles.includes(role) || state.user?.role === role
      },
      hasAnyRole: (targetRoles) => {
        const state = get()
        return targetRoles.some((r) => state.roles.includes(r) || state.user?.role === r)
      },
      hasPermission: (permission) => {
        const state = get()
        const isSuper =
          state.roles.includes("SUPER_ADMIN") ||
          state.user?.role === "SUPER_ADMIN" ||
          state.user?.adminRole === "SUPER_ADMIN" ||
          state.user?.admin_role === "SUPER_ADMIN"
        if (isSuper) return true
        return state.permissions.includes(permission)
      },
      hasAnyPermission: (targetPermissions) => {
        const state = get()
        const isSuper =
          state.roles.includes("SUPER_ADMIN") ||
          state.user?.role === "SUPER_ADMIN" ||
          state.user?.adminRole === "SUPER_ADMIN" ||
          state.user?.admin_role === "SUPER_ADMIN"
        if (isSuper) return true
        return targetPermissions.some((p) => state.permissions.includes(p))
      },
    }),
    {
      name: "auth-storage",
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)
