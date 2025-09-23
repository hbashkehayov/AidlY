import { createClient as createSupabaseClient } from '@/lib/supabase/server'
import type { Database } from '@/types/database'
import type { SupabaseClient } from '@supabase/supabase-js'

// Type wrapper to make Supabase operations more permissive
export async function createTypedClient(): Promise<SupabaseClient<any, 'public', any>> {
  const client = await createSupabaseClient()
  return client as any
}

// Helper types for common queries
export interface SupabaseResponse<T = any> {
  data: T | null
  error: any
  count?: number | null
}

export interface SupabaseQuery<T = any> {
  data: T[] | null
  error: any
  count?: number | null
}