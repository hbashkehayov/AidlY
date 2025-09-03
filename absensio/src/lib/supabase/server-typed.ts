import { createClient as createSupabaseClient } from '@/lib/supabase/server'

// Create a more permissive typed client
export async function createClient() {
  const client = await createSupabaseClient()
  // Cast to any to bypass strict typing issues
  return client as any
}

export async function createServiceClient() {
  const { createServiceClient: createSupabaseServiceClient } = await import('@/lib/supabase/server')
  const client = await createSupabaseServiceClient()
  return client as any
}