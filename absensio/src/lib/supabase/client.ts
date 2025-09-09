import { createBrowserClient } from '@supabase/ssr'
import { Database } from '@/types/database'

// Create a singleton client to avoid recreation issues
let clientInstance: ReturnType<typeof createBrowserClient<Database>> | null = null

export function createClient() {
  // Return existing instance if available
  if (clientInstance) {
    return clientInstance
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Missing Supabase environment variables:', {
      url: !!supabaseUrl,
      key: !!supabaseAnonKey,
      env: process.env
    })
    
    // Try to provide helpful debugging info
    if (typeof window !== 'undefined') {
      console.log('Running in browser, checking environment variables...')
      console.log('NEXT_PUBLIC_SUPABASE_URL exists:', !!process.env.NEXT_PUBLIC_SUPABASE_URL)
      console.log('NEXT_PUBLIC_SUPABASE_ANON_KEY exists:', !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    }
    
    throw new Error('Missing Supabase environment variables')
  }

  // Create and cache the client instance
  clientInstance = createBrowserClient<Database>(supabaseUrl, supabaseAnonKey)
  
  return clientInstance
}