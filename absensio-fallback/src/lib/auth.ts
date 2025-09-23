import { createClient as createBrowserClient } from './supabase/client'
import { createClient as createServerClient } from './supabase/server'
import { type User, type UserRole } from './types'

export async function getCurrentUser() {
  try {
    const supabase = await createServerClient()

    const { data: { user: authUser }, error } = await supabase.auth.getUser()

    if (error || !authUser) {
      return null
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .single()

    if (profileError || !profile) {
      console.error('Error fetching user profile:', profileError)
      return null
    }

    return profile as User
  } catch (error) {
    console.error('Error in getCurrentUser:', error)
    return null
  }
}

export async function signIn(email: string, password: string) {
  const supabase = createBrowserClient()

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  return { data, error }
}

export async function signOut() {
  const supabase = createBrowserClient()
  const { error } = await supabase.auth.signOut()
  return { error }
}

export async function signUp(email: string, password: string, fullName: string) {
  const supabase = createBrowserClient()

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
      },
    },
  })

  return { data, error }
}

export function hasRole(user: User | null, role: UserRole): boolean {
  return user?.role === role
}

export function hasAnyRole(user: User | null, roles: UserRole[]): boolean {
  return user ? roles.includes(user.role) : false
}

export function canApproveLeave(user: User | null): boolean {
  return hasAnyRole(user, ['team_lead', 'team_leader', 'admin'])
}

export function canViewReports(user: User | null): boolean {
  return hasAnyRole(user, ['accountant', 'admin'])
}

export function canManageUsers(user: User | null): boolean {
  return hasRole(user, 'admin')
}