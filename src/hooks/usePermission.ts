"use client"

import { useAuthStore } from "@/store/useAuthStore"
import { PermissionCode, RoleCode } from "@/types/auth-rbac"

export function usePermission() {
  const { user, roles, permissions, hasRole, hasAnyRole, hasPermission, hasAnyPermission } = useAuthStore()

  const isSuperAdmin =
    roles.includes("SUPER_ADMIN") ||
    user?.role === "SUPER_ADMIN" ||
    user?.adminRole === "SUPER_ADMIN" ||
    user?.admin_role === "SUPER_ADMIN"

  const hasAllPermissions = (targetPermissions: (PermissionCode | string)[]) => {
    if (isSuperAdmin) return true
    return targetPermissions.every((p) => permissions.includes(p))
  }

  return {
    user,
    roles,
    permissions,
    isSuperAdmin,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    hasRole,
    hasAnyRole,
  }
}
