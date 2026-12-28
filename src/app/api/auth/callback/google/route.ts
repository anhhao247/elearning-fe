import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  const baseUrl = (
    process.env.FRONTEND_URL ||
    process.env.NEXT_PUBLIC_FRONTEND_URL ||
    request.url
  ).replace(/\/+$/, "")

  try {
    const { searchParams } = new URL(request.url)
    const token = searchParams.get("token")

    if (!token) {
      return NextResponse.redirect(
        new URL("/login?error=missing_token", baseUrl)
      )
    }

    // Redirect về /login kèm token query param để FE lưu vào store
    const response = NextResponse.redirect(
      new URL(`/login?token=${encodeURIComponent(token)}`, baseUrl)
    )
    
    // Set token cookie (non-httpOnly để đồng bộ với useAuthStore & AuthInitializer ở client)
    response.cookies.set({
      name: "auth_token",
      value: token,
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: "/",
    })

    return response
  } catch (error) {
    console.error("OAuth callback error:", error)
    return NextResponse.redirect(
      new URL("/login?error=callback_failed", baseUrl)
    )
  }
}
