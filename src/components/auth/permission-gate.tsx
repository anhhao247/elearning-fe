"use client"

import React from "react"
import { useAuthStore } from "@/store/useAuthStore"
import { PermissionCode, RoleCode } from "@/types/auth-rbac"

export interface PermissionGateProps {
  permission?: PermissionCode | string
  anyPermissions?: (PermissionCode | string)[]
  allPermissions?: (PermissionCode | string)[]
  role?: RoleCode | string
  anyRoles?: (RoleCode | string)[]
  fallback?: React.ReactNode
  children: React.ReactNode
}

export function PermissionGate({
  permission,
  anyPermissions,
  allPermissions,
  role,
  anyRoles,
  fallback = null,
  children,
}: PermissionGateProps) {
  const { hasPermission, hasAnyPermission, hasRole, hasAnyRole } = useAuthStore()

  // 1. Check permissions
  if (permission && !hasPermission(permission)) {
    return <>{fallback}</>
  }

  if (anyPermissions && anyPermissions.length > 0 && !hasAnyPermission(anyPermissions)) {
    return <>{fallback}</>
  }

  if (allPermissions && allPermissions.length > 0) {
    const hasAll = allPermissions.every((p) => hasPermission(p))
    if (!hasAll) return <>{fallback}</>
  }

  // 2. Check roles
  if (role && !hasRole(role)) {
    return <>{fallback}</>
  }

  if (anyRoles && anyRoles.length > 0 && !hasAnyRole(anyRoles)) {
    return <>{fallback}</>
  }

  return <>{children}</>
}
