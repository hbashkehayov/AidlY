import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  
  // Sign out the user
  await supabase.auth.signOut()
  
  // Clear all auth-related cookies
  const cookieStore = await cookies()
  const allCookies = cookieStore.getAll()
  
  // Create response with redirect
  const response = NextResponse.redirect(new URL('/login', request.url))
  
  // Clear Supabase auth cookies
  allCookies.forEach((cookie: any) => {
    if (cookie.name.includes('supabase') || cookie.name.includes('auth')) {
      response.cookies.set(cookie.name, '', {
        maxAge: 0,
        path: '/',
        expires: new Date(0)
      })
    }
  })
  
  // Also set cache control headers to prevent caching
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
  response.headers.set('Pragma', 'no-cache')
  response.headers.set('Expires', '0')
  
  return response
}