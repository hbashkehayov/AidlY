import { redirect } from 'next/navigation'
import { getUser } from '@/lib/auth/auth-utils'
import { createClient } from '@/lib/supabase/server'

export default async function Home() {
  const user = await getUser()
  
  if (user) {
    const supabase = await createClient()
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()
    
    const redirectPath = (profile as any)?.role === 'admin' ? '/admin-dashboard' : '/dashboard'
    redirect(redirectPath)
  } else {
    redirect('/login')
  }
}
