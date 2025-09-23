import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { LeaveManagement } from '@/components/admin/leave-management'

async function getTeamLeaveRequests(userRole: string, userTeamId?: string) {
  const supabase = await createClient()

  // For team leaders, filter requests by getting user IDs from their team first
  if ((userRole === 'team_lead' || userRole === 'team_leader') && userTeamId) {
    // First, get all user IDs from the team leader's team
    const { data: teamMembers, error: teamError } = await supabase
      .from('profiles')
      .select('id')
      .eq('team_id', userTeamId)

    if (teamError) {
      console.error('Error fetching team members:', teamError)
      return []
    }

    const teamMemberIds = teamMembers?.map(member => member.id) || []

    if (teamMemberIds.length === 0) {
      return [] // No team members found
    }

    // Then, get leave requests for those team members
    const { data: requests, error } = await supabase
      .from('leave_requests')
      .select(`
        *,
        user:profiles!leave_requests_user_id_fkey(
          id,
          full_name,
          email,
          team_id,
          role
        ),
        approver:profiles!leave_requests_approver_id_fkey(
          id,
          full_name,
          email
        )
      `)
      .in('user_id', teamMemberIds)
      .order('created_at', { ascending: true })

    if (error) {
      console.error('Error fetching team leave requests:', error)
      return []
    }

    return requests || []
  }

  // For admins, get all requests
  const { data: requests, error } = await supabase
    .from('leave_requests')
    .select(`
      *,
      user:profiles!leave_requests_user_id_fkey(
        id,
        full_name,
        email,
        team_id,
        role
      ),
      approver:profiles!leave_requests_approver_id_fkey(
        id,
        full_name,
        email
      )
    `)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Error fetching leave requests:', error)
    return []
  }

  return requests || []
}

export default async function ApprovalsPage() {
  const user = await getCurrentUser()

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-lg font-medium">Unauthorized</h2>
          <p className="text-muted-foreground">Please log in to access team approvals.</p>
        </div>
      </div>
    )
  }

  // Check if user has permission to view team approvals
  if (!['team_lead', 'team_leader', 'admin'].includes(user.role)) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-lg font-medium">Access Denied</h2>
          <p className="text-muted-foreground">You don't have permission to view team approvals.</p>
        </div>
      </div>
    )
  }

  const allRequests = await getTeamLeaveRequests(user.role, user.team_id)

  const getTitle = () => {
    return user.role === 'admin' ? 'Leave Approvals Management' : 'Team Leave Approvals'
  }

  const getDescription = () => {
    return user.role === 'admin'
      ? 'Manage all company leave requests with advanced filtering and export capabilities'
      : 'Manage your team\'s leave requests with advanced filtering and export capabilities'
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">{getTitle()}</h1>
        <p className="text-muted-foreground">
          {getDescription()}
        </p>
      </div>

      {/* Team Leave Request Management Section with Export Capabilities */}
      <LeaveManagement
        initialRequests={allRequests}
        userRole={user.role}
        enableExport={true}
        teamId={user.team_id}
      />
    </div>
  )
}