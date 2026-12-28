"use client"

import { useEffect, useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { useAuthStore } from "@/store/useAuthStore"
import { ADMIN_ROLES } from "@/types/auth-rbac"
import { toast } from "sonner"

interface RoleGuardProps {
  children: React.ReactNode
  allowedRole?: string
  allowedRoles?: string[]
}

export function RoleGuard({ children, allowedRole, allowedRoles }: RoleGuardProps) {
  const { user, roles, _hasHydrated, isLoggingOut } = useAuthStore()
  const router = useRouter()
  const pathname = usePathname()
  const [isAuthorized, setIsAuthorized] = useState(false)

  useEffect(() => {
    if (_hasHydrated) {
      if (isLoggingOut) {
        // Người dùng đang chủ động đăng xuất, bỏ qua kiểm tra để router.push("/login") tự xử lý
        return
      }

      if (!user) {
        toast.error("Bạn cần đăng nhập để truy cập trang này")
        router.push("/login")
        return
      }

      const userRoles = Array.isArray(user.roles) && user.roles.length > 0
        ? user.roles
        : (roles.length > 0 ? roles : (user.role ? [user.role] : []))

      const targetRoles = [
        ...(allowedRoles || []),
        ...(allowedRole ? [allowedRole] : []),
      ]

      // Kiểm tra quyền Admin (hỗ trợ cả ADMIN chung và các sub-roles quản trị)
      const requiresAdmin = targetRoles.includes("ADMIN") || targetRoles.some((r) => ADMIN_ROLES.includes(r as any))
      const hasAdminAccess = userRoles.some((r) => ADMIN_ROLES.includes(r as any)) || user.role === "ADMIN" || Boolean(user.adminRole)

      if (requiresAdmin && hasAdminAccess) {
        setIsAuthorized(true)
        return
      }

      // Kiểm tra quyền Giảng viên
      const requiresInstructor = targetRoles.includes("INSTRUCTOR")
      const hasInstructorRole = userRoles.includes("INSTRUCTOR") || user.role === "INSTRUCTOR"

      if (requiresInstructor) {
        if (hasInstructorRole) {
          setIsAuthorized(true)
          return
        }

        // Special case: Cho phép user có instructorStatus là PENDING vào trang /lms/courses trong lúc chờ duyệt
        if (user.instructorStatus === "PENDING") {
          if (pathname.startsWith("/lms/courses")) {
            setIsAuthorized(true)
            return
          } else {
            toast.error("Bạn chỉ có quyền truy cập trang Khóa học trong lúc chờ duyệt")
            router.push("/lms/courses")
            return
          }
        }
      }

      // Kiểm tra chung cho các role khác
      const hasMatchRole = targetRoles.some((r) => userRoles.includes(r) || user.role === r)
      if (targetRoles.length > 0 && !hasMatchRole) {
        toast.error("Bạn không có quyền truy cập trang này")
        router.push("/")
        return
      }

      setIsAuthorized(true)
    }
  }, [_hasHydrated, user, roles, allowedRole, allowedRoles, router, pathname, isLoggingOut])

  if (!isAuthorized) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    )
  }

  return <>{children}</>
}
