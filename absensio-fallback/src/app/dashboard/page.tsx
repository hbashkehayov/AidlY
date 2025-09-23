import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { StatsCards } from '@/components/dashboard/stats-cards'
import { LeaveRequestsTable } from '@/components/tables/leave-requests-table'
import { LeaveRequestForm } from '@/components/forms/leave-request-form'
import { OnLeaveToday } from '@/components/dashboard/on-leave-today'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'

async function getEmployeeDashboardData(userId: string) {
  const supabase = await createClient()

  const [userProfile, leaveRequests] = await Promise.all([
    supabase
      .from('profiles')
      .select('annual_leave_days, used_leave_days, avatar_url')
      .eq('id', userId)
      .single(),

    supabase
      .from('leave_requests')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .limit(10),
  ])

  const pendingRequests = leaveRequests.data?.filter(r => r.status === 'pending').length || 0

  // Calculate approved days by leave type for current year
  const currentYear = new Date().getFullYear()
  const approvedRequests = leaveRequests.data?.filter(r =>
    r.status === 'approved' &&
    new Date(r.created_at).getFullYear() === currentYear
  ) || []

  const approvedPaidDays = approvedRequests
    .filter(r => r.type === 'paid')
    .reduce((sum, r) => sum + r.working_days, 0)

  const approvedUnpaidDays = approvedRequests
    .filter(r => r.type === 'unpaid')
    .reduce((sum, r) => sum + r.working_days, 0)

  const approvedOtherDays = approvedRequests
    .filter(r => !['paid', 'unpaid'].includes(r.type))
    .reduce((sum, r) => sum + r.working_days, 0)

  return {
    stats: {
      leaveBalance: (userProfile.data?.annual_leave_days || 0) - (userProfile.data?.used_leave_days || 0),
      pendingRequests,
      approvedPaidDays,
      approvedUnpaidDays,
      approvedOtherDays,
    },
    requests: leaveRequests.data || [],
  }
}

async function getTeamLeadDashboardData(userId: string) {
  try {
    const supabase = await createClient()

    // Get user profile first, then team information separately
    const { data: currentUserProfile, error: profileError } = await supabase
      .from('profiles')
      .select('id, role, team_id')
      .eq('id', userId)
      .single()


    if (!currentUserProfile?.team_id) {
      return {
        stats: { pendingRequests: 0, onLeaveToday: 0, teamMembers: 0, approvedPaidDays: 0, approvedUnpaidDays: 0, approvedOtherDays: 0 },
        requests: [],
        teamInfo: null,
        teamOnLeaveToday: [],
      }
    }

    // Get team information separately
    const { data: teamInfo } = await supabase
      .from('teams')
      .select('id, name, description, team_leader_id')
      .eq('id', currentUserProfile.team_id)
      .single()

    // Use RLS to automatically filter pending requests by team
    // Use explicit foreign key to specify we want the user who submitted the request
    const { data: pendingRequests, error: pendingError } = await supabase
      .from('leave_requests')
      .select(`
        *,
        user:profiles!leave_requests_user_id_fkey(full_name, email, avatar_url)
      `)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })


    // Get team members count
    const { data: teamMembers } = await supabase
      .from('profiles')
      .select('id, full_name, email, role')
      .eq('team_id', currentUserProfile.team_id)

    // Get team members on leave today using RLS
    const today = new Date().toISOString().split('T')[0]
    const { data: onLeaveTodayData } = await supabase
      .from('leave_requests')
      .select(`
        *,
        user:profiles!leave_requests_user_id_fkey(full_name, email, avatar_url)
      `)
      .eq('status', 'approved')
      .lte('start_date', today)
      .gte('end_date', today)

    // Get all approved requests for the team this year for breakdown
    const currentYear = new Date().getFullYear()
    const { data: allApprovedRequests } = await supabase
      .from('leave_requests')
      .select('working_days, type')
      .eq('status', 'approved')
      .gte('created_at', `${currentYear}-01-01`)
      .in('user_id', teamMembers?.map(member => member.id) || [])

    const approvedPaidDays = allApprovedRequests?.filter(r => r.type === 'paid').reduce((sum, r) => sum + (r.working_days || 0), 0) || 0
    const approvedUnpaidDays = allApprovedRequests?.filter(r => r.type === 'unpaid').reduce((sum, r) => sum + (r.working_days || 0), 0) || 0
    const approvedOtherDays = allApprovedRequests?.filter(r => !['paid', 'unpaid'].includes(r.type)).reduce((sum, r) => sum + (r.working_days || 0), 0) || 0

    return {
      stats: {
        pendingRequests: pendingRequests?.length || 0,
        onLeaveToday: onLeaveTodayData?.length || 0,
        teamMembers: teamMembers?.length || 0,
        approvedPaidDays,
        approvedUnpaidDays,
        approvedOtherDays,
      },
      requests: pendingRequests || [],
      teamInfo: teamInfo || null,
      teamOnLeaveToday: onLeaveTodayData || [],
    }
  } catch (error) {
    console.error('Error in getTeamLeadDashboardData:', error)
    return {
      stats: { pendingRequests: 0, onLeaveToday: 0, teamMembers: 0, approvedPaidDays: 0, approvedUnpaidDays: 0, approvedOtherDays: 0 },
      requests: [],
      teamInfo: null,
      teamOnLeaveToday: [],
    }
  }
}

async function getAdminDashboardData() {
  const supabase = await createClient()

  const today = new Date().toISOString().split('T')[0]

  const [users, pendingRequests, allApprovedRequests, onLeaveTodayData] = await Promise.all([
    supabase
      .from('profiles')
      .select('id')
      .neq('role', 'admin'),

    supabase
      .from('leave_requests')
      .select(`
        *,
        user:profiles!leave_requests_user_id_fkey(
          id,
          full_name,
          email,
          role,
          avatar_url
        )
      `)
      .eq('status', 'pending')
      .order('created_at', { ascending: true }),

    supabase
      .from('leave_requests')
      .select('working_days, type')
      .eq('status', 'approved')
      .gte('created_at', `${new Date().getFullYear()}-01-01`),

    supabase
      .from('leave_requests')
      .select(`
        *,
        user:profiles!leave_requests_user_id_fkey(
          id,
          full_name,
          email,
          role,
          team_id,
          avatar_url
        )
      `)
      .eq('status', 'approved')
      .lte('start_date', today)
      .gte('end_date', today)
  ])

  // Calculate breakdown by leave type
  const approvedPaidDays = allApprovedRequests.data?.filter(r => r.type === 'paid').reduce((sum, r) => sum + (r.working_days || 0), 0) || 0
  const approvedUnpaidDays = allApprovedRequests.data?.filter(r => r.type === 'unpaid').reduce((sum, r) => sum + (r.working_days || 0), 0) || 0
  const approvedOtherDays = allApprovedRequests.data?.filter(r => !['paid', 'unpaid'].includes(r.type)).reduce((sum, r) => sum + (r.working_days || 0), 0) || 0

  return {
    stats: {
      totalEmployees: users.data?.length || 0,
      pendingRequests: pendingRequests.data?.length || 0,
      approvedPaidDays,
      approvedUnpaidDays,
      approvedOtherDays,
    },
    requests: pendingRequests.data || [],
    onLeaveToday: onLeaveTodayData.data || [],
  }
}

export default async function DashboardPage() {
  const user = await getCurrentUser()

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-lg font-medium">Welcome to Absensio</h2>
          <p className="text-muted-foreground">Your leave management system is ready to use.</p>
          <p className="text-sm text-muted-foreground mt-4">
            It looks like your profile isn&apos;t set up yet. Please contact your administrator to create your profile.
          </p>
        </div>
      </div>
    )
  }

  let dashboardData: any
  try {
    switch (user.role) {
      case 'team_lead':
      case 'team_leader':
        dashboardData = await getTeamLeadDashboardData(user.id)
        break
      case 'admin':
      case 'accountant':
        dashboardData = await getAdminDashboardData()
        break
      default:
        dashboardData = await getEmployeeDashboardData(user.id)
    }
  } catch (error) {
    console.error('Error loading dashboard data:', error)
    dashboardData = {
      stats: {},
      requests: [],
      onLeaveToday: []
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">
          Welcome back, {user.full_name}
        </h1>
        <p className="text-muted-foreground">
          {user.role === 'employee'
            ? "Here's your leave overview and requests."
            : (user.role === 'team_lead' || user.role === 'team_leader')
            ? "Here's what's happening with your team today."
            : user.role === 'accountant'
            ? "Here's an overview of company leave data."
            : "Here's your company overview and management tools."
          }
        </p>
      </div>

      <StatsCards stats={dashboardData.stats} userRole={user.role} />

      {/* Employee Dashboard - Simple tabs for personal leave management */}
      {user.role === 'employee' && (
        <Tabs defaultValue="requests" className="space-y-4">
          <TabsList>
            <TabsTrigger value="requests">My Requests</TabsTrigger>
            <TabsTrigger value="new-request">New Request</TabsTrigger>
          </TabsList>

          <TabsContent value="requests" className="space-y-4">
            <LeaveRequestsTable
              requests={dashboardData.requests}
              user={user}
            />
          </TabsContent>

          <TabsContent value="new-request" className="space-y-4">
            <LeaveRequestForm />
          </TabsContent>
        </Tabs>
      )}

      {/* Team Lead Dashboard - Focus on team management */}
      {(user.role === 'team_lead' || user.role === 'team_leader') && (
        <div className="grid gap-6">
          {/* Team Members on Leave Today */}
          {dashboardData.teamOnLeaveToday && dashboardData.teamOnLeaveToday.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Team Members on Leave Today</CardTitle>
                <CardDescription>
                  {dashboardData.teamOnLeaveToday.length} team member{dashboardData.teamOnLeaveToday.length === 1 ? ' is' : 's are'} on leave today
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3">
                  {dashboardData.teamOnLeaveToday.map((leave: any) => (
                    <div key={leave.id} className="flex items-center justify-between p-4 border rounded-lg bg-blue-50 dark:bg-blue-950/20">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium">{leave.user?.full_name}</p>
                        <p className="text-sm text-muted-foreground">
                          {leave.type} • {new Date(leave.start_date).toLocaleDateString()} - {new Date(leave.end_date).toLocaleDateString()}
                        </p>
                        {leave.note && (
                          <p className="text-xs text-muted-foreground italic mt-1 truncate">{leave.note}</p>
                        )}
                      </div>
                      <div className="flex-shrink-0 ml-4">
                        <Badge variant="outline" className="bg-green-100 text-green-800 border-green-300">
                          On Leave
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Pending Approval Requests */}
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Pending Approvals</h2>
              <p className="text-sm text-muted-foreground">
                {dashboardData.requests?.length || 0} request{(dashboardData.requests?.length || 0) === 1 ? '' : 's'} awaiting your approval
              </p>
            </div>

            <LeaveRequestsTable
              requests={dashboardData.requests}
              user={user}
              showActions={true}
            />
          </div>
        </div>
      )}

      {/* Admin and Accountant Dashboard - Overview and quick insights */}
      {(user.role === 'admin' || user.role === 'accountant') && (
        <div className="space-y-6">
          {/* On Leave Today Section */}
          <OnLeaveToday leaves={dashboardData.onLeaveToday || []} />

          {/* Pending Approvals Section with full functionality */}
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Pending Approvals</h2>
              <p className="text-sm text-muted-foreground">
                {dashboardData.requests?.length || 0} request{(dashboardData.requests?.length || 0) === 1 ? '' : 's'} awaiting approval
              </p>
            </div>

            <LeaveRequestsTable
              requests={dashboardData.requests}
              user={user}
              showActions={true}
            />

            {dashboardData.requests.length > 5 && (
              <div className="text-center">
                <Link href="/dashboard/reports" className="text-sm text-primary hover:underline">
                  View all requests in Leave Management →
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}