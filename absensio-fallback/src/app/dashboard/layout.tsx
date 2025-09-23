import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Sidebar } from '@/components/layout/sidebar'
import { type UserWithTeam } from '@/lib/types'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await getCurrentUser()

  if (!user) {
    redirect('/login')
  }

  // Fetch team information for all users who have a team_id
  let userWithTeam: UserWithTeam = user
  if (user.team_id) {
    try {
      const supabase = await createClient()
      const { data: teamData } = await supabase
        .from('teams')
        .select('id, name, description')
        .eq('id', user.team_id)
        .single()

      if (teamData) {
        userWithTeam = { ...user, team: teamData }
      }
    } catch (error) {
      console.error('Error fetching team data:', error)
    }
  }

  return (
    <div className="flex h-screen">
      <Sidebar user={userWithTeam} />
      <main className="flex-1 overflow-y-auto bg-background">
        <div className="p-6 lg:p-8">
          {children}
        </div>
      </main>
    </div>
  )
}