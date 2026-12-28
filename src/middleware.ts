import { NextResponse, type NextRequest } from "next/server"
import { ADMIN_ROLES, type RoleCode } from "@/types/auth-rbac"

interface JwtPayload {
  sub?: string
  roles?: RoleCode[] | string[]
  role?: string
  iat?: number
  exp?: number
}

/**
 * Giải mã JWT an toàn trong môi trường Edge Runtime (không cần thư viện ngoài)
 */
function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split(".")
    if (parts.length < 2) return null
    const base64Url = parts[1]
    if (!base64Url) return null

    let base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/")
    while (base64.length % 4) {
      base64 += "="
    }

    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    )
    return JSON.parse(jsonPayload)
  } catch {
    return null
  }
}

/**
 * Gắn các security headers tiêu chuẩn để bảo vệ chống clickjacking, MIME sniffing...
 */
function addSecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Frame-Options", "DENY")
  response.headers.set("X-Content-Type-Options", "nosniff")
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")
  response.headers.set("X-XSS-Protection", "1; mode=block")
  return response
}

const AUTH_ROUTES = ["/login", "/register"]
const ADMIN_ROUTE_PREFIX = "/admin"
const LMS_ROUTE_PREFIX = "/lms"
const PROTECTED_PREFIXES = [
  "/my-profile",
  "/courses/learning",
  "/become-instructor",
]

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  // 1. Trích xuất token từ cookies
  const token =
    request.cookies.get("auth_token")?.value ||
    request.cookies.get("accessToken")?.value ||
    request.cookies.get("token")?.value

  let decoded: JwtPayload | null = null
  let isTokenValid = false

  if (token) {
    decoded = decodeJwtPayload(token)
    if (decoded?.exp) {
      // exp tính bằng giây, Date.now() tính bằng mili-giây
      isTokenValid = decoded.exp * 1000 > Date.now()
    } else if (decoded) {
      isTokenValid = true
    }
  }

  // 2. Trích xuất roles từ payload
  const userRoles: string[] = []
  if (decoded?.roles && Array.isArray(decoded.roles)) {
    userRoles.push(...decoded.roles)
  }
  if (decoded?.role && typeof decoded.role === "string") {
    userRoles.push(decoded.role)
  }

  const isAdmin = userRoles.some(
    (r) => ADMIN_ROLES.includes(r as RoleCode) || r === "ADMIN"
  )
  const isInstructor = userRoles.includes("INSTRUCTOR") || isAdmin

  // 3. Xử lý Auth Routes (/login, /register)
  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  )
  if (isAuthRoute) {
    // Cho phép callback OAuth (/login?token=... hoặc /login?error=...) đi qua để client lưu token vào store
    const isOAuthCallback =
      pathname === "/login" &&
      (request.nextUrl.searchParams.has("token") ||
        request.nextUrl.searchParams.has("error"))

    if (isTokenValid && !isOAuthCallback) {
      // Đã đăng nhập hợp lệ -> điều hướng về trang tương ứng với quyền
      const redirectUrl = request.nextUrl.searchParams.get("redirect")
      if (redirectUrl && redirectUrl.startsWith("/")) {
        return NextResponse.redirect(new URL(redirectUrl, request.url))
      }
      if (isAdmin) {
        return NextResponse.redirect(new URL("/admin", request.url))
      }
      if (isInstructor) {
        return NextResponse.redirect(new URL("/lms", request.url))
      }
      return NextResponse.redirect(new URL("/", request.url))
    }
    return addSecurityHeaders(NextResponse.next())
  }

  // 4. Xử lý Admin Routes (/admin, /admin/*)
  if (pathname === ADMIN_ROUTE_PREFIX || pathname.startsWith(`${ADMIN_ROUTE_PREFIX}/`)) {
    if (!isTokenValid) {
      const loginUrl = new URL("/login", request.url)
      loginUrl.searchParams.set("redirect", `${pathname}${search}`)
      const response = NextResponse.redirect(loginUrl)
      if (token && !isTokenValid) {
        response.cookies.delete("auth_token")
      }
      return response
    }

    if (!isAdmin) {
      // Không có quyền quản trị -> chuyển về trang chủ
      return NextResponse.redirect(new URL("/", request.url))
    }

    return addSecurityHeaders(NextResponse.next())
  }

  // 5. Xử lý LMS / Instructor Routes (/lms, /lms/*)
  if (pathname === LMS_ROUTE_PREFIX || pathname.startsWith(`${LMS_ROUTE_PREFIX}/`)) {
    if (!isTokenValid) {
      const loginUrl = new URL("/login", request.url)
      loginUrl.searchParams.set("redirect", `${pathname}${search}`)
      const response = NextResponse.redirect(loginUrl)
      if (token && !isTokenValid) {
        response.cookies.delete("auth_token")
      }
      return response
    }

    // Ngoại lệ: Cho phép vào /lms/courses với ứng viên đang chờ duyệt (role-guard ở client sẽ kiểm tra kỹ hơn)
    if (!isInstructor && !pathname.startsWith("/lms/courses")) {
      return NextResponse.redirect(new URL("/become-instructor", request.url))
    }

    return addSecurityHeaders(NextResponse.next())
  }

  // 6. Xử lý Protected Routes (/my-profile/*, /courses/learning/*, /become-instructor/*)
  const isProtectedRoute = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
  if (isProtectedRoute) {
    if (!isTokenValid) {
      const loginUrl = new URL("/login", request.url)
      loginUrl.searchParams.set("redirect", `${pathname}${search}`)
      const response = NextResponse.redirect(loginUrl)
      if (token && !isTokenValid) {
        response.cookies.delete("auth_token")
      }
      return response
    }

    return addSecurityHeaders(NextResponse.next())
  }

  // 7. Các route công khai còn lại
  return addSecurityHeaders(NextResponse.next())
}

export const config = {
  matcher: [
    /*
     * Khớp tất cả các request paths ngoại trừ:
     * - /api/* (API routes)
     * - /_next/static (static files)
     * - /_next/image (image optimization files)
     * - /favicon.ico (favicon)
     * - Các file tĩnh có đuôi mở rộng phổ biến
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm)$).*)",
  ],
}
