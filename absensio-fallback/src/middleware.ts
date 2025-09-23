import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  // Skip middleware for static assets and API routes
  if (
    request.nextUrl.pathname.startsWith('/_next') ||
    request.nextUrl.pathname.startsWith('/api') ||
    request.nextUrl.pathname.includes('.')
  ) {
    return response
  }

  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
            response = NextResponse.next({
              request,
            })
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            )
          },
        },
      }
    )

    const { data: { user } } = await supabase.auth.getUser()
    const url = request.nextUrl.clone()

    // If user is authenticated, trigger yearly reset check
    if (user && url.pathname.startsWith('/dashboard')) {
      try {
        // Force a profile update which will trigger the auto_reset_if_needed trigger
        await supabase
          .from('profiles')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', user.id)
          .single()
      } catch (error) {
        // Silent fail - the reset will be attempted on next profile access
        console.log('Yearly reset check performed')
      }
    }

    // Redirect authenticated users away from auth pages
    if (user && (url.pathname === '/login' || url.pathname === '/auth' || url.pathname === '/')) {
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }

    // Redirect unauthenticated users to auth
    if (!user && url.pathname.startsWith('/dashboard')) {
      url.pathname = '/auth'
      return NextResponse.redirect(url)
    }

    // For authenticated users accessing dashboard routes, apply role-based protection
    if (user && url.pathname.startsWith('/dashboard/')) {
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single()
          .throwOnError()

        if (profile) {
          // Define role-based route restrictions
          const rolePermissions: Record<string, string[]> = {
            employee: ['/dashboard', '/dashboard/requests', '/dashboard/calendar', '/dashboard/profile'],
            team_leader: ['/dashboard', '/dashboard/requests', '/dashboard/calendar', '/dashboard/approvals', '/dashboard/profile'],
            team_lead: ['/dashboard', '/dashboard/requests', '/dashboard/calendar', '/dashboard/approvals', '/dashboard/profile'], // Support both naming conventions
            accountant: ['/dashboard', '/dashboard/requests', '/dashboard/calendar', '/dashboard/reports', '/dashboard/approvals', '/dashboard/documents', '/dashboard/profile'],
            admin: [] // Admins can access all routes
          }

          // Check if the current route is allowed for the user's role
          const allowedRoutes = rolePermissions[profile.role] || []
          const isAllowed = profile.role === 'admin' ||
                           allowedRoutes.includes(url.pathname) ||
                           allowedRoutes.some(route => url.pathname.startsWith(route + '/'))

          if (!isAllowed) {
            // Redirect unauthorized users back to their dashboard
            url.pathname = '/dashboard'
            return NextResponse.redirect(url)
          }
        }
      } catch (error) {
        // If user profile doesn't exist or there's an error, redirect to dashboard
        // The dashboard will handle profile creation
        if (url.pathname !== '/dashboard') {
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }
    }

    return response
  } catch (error) {
    console.error('Middleware error:', error)
    return response
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}