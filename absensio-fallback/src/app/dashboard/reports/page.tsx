import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { LeaveManagement } from '@/components/admin/leave-management'

async function getAllLeaveRequests() {
  const supabase = await createClient()

  const { data: requests, error } = await supabase
    .from('leave_requests')
    .select(`
      *,
      user:profiles!leave_requests_user_id_fkey(
        id,
        full_name,
        email,
        team_id,
        role,
        avatar_url
      ),
      approver:profiles!leave_requests_approver_id_fkey(
        id,
        full_name,
        email,
        avatar_url
      )
    `)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Error fetching leave requests:', error)
    return []
  }

  return requests || []
}

export default async function ReportsPage() {
  const user = await getCurrentUser()

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-lg font-medium">Unauthorized</h2>
          <p className="text-muted-foreground">Please log in to access reports.</p>
        </div>
      </div>
    )
  }

  // Check if user has permission to view reports
  if (!['admin', 'accountant', 'team_lead', 'team_leader'].includes(user.role)) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-lg font-medium">Access Denied</h2>
          <p className="text-muted-foreground">You don't have permission to view reports.</p>
        </div>
      </div>
    )
  }

  const allRequests = await getAllLeaveRequests()

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Leave Management and Reports</h1>
        <p className="text-muted-foreground">
          Manage all leave requests with advanced filtering and export capabilities
        </p>
      </div>

      {/* Leave Request Management Section with Export Capabilities */}
      <LeaveManagement initialRequests={allRequests} userRole={user.role} enableExport={true} />
    </div>
  )
}