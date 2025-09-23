import { notFound } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { ProfileHeader } from '@/components/profile/profile-header'
import { ProfileStats } from '@/components/profile/profile-stats'
import { LeaveHistory } from '@/components/profile/leave-history'
import { ProfileInfo } from '@/components/profile/profile-info'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'

interface ProfilePageProps {
  params: Promise<{ id: string }>
}

async function getProfileData(profileId: string, currentUserId: string) {
  console.log('🔍 getProfileData: Looking for profile ID:', profileId)
  const supabase = await createClient()

  // Get profile information first
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select(`
      id,
      email,
      full_name,
      role,
      team_id,
      annual_leave_days,
      used_leave_days,
      avatar_url,
      created_at,
      updated_at
    `)
    .eq('id', profileId)
    .single()

  console.log('📊 getProfileData: Profile query result:', !!profile, 'Error:', profileError?.message)

  if (profileError || !profile) {
    console.log('❌ getProfileData: No profile found or error occurred')
    return null
  }

  console.log('✅ getProfileData: Found profile for:', profile.full_name)

  // Get team information separately if user has a team
  let teamData = null
  if (profile.team_id) {
    const { data: team } = await supabase
      .from('teams')
      .select('id, name, description, team_leader_id')
      .eq('id', profile.team_id)
      .single()

    if (team) {
      teamData = team
    }
  }

  // Get leave requests for this user
  const { data: leaveRequests } = await supabase
    .from('leave_requests')
    .select(`
      id,
      type,
      start_date,
      end_date,
      working_days,
      status,
      note,
      created_at,
      approved_at,
      rejection_reason,
      approver_id
    `)
    .eq('user_id', profileId)
    .order('created_at', { ascending: true })
    .limit(20)

  // Get leave balance audit history (same as audit logs component)
  const { data: balanceHistoryRaw } = await supabase
    .from('leave_balance_audit')
    .select(`
      id,
      old_value,
      new_value,
      change_reason,
      created_at,
      changed_by:profiles!leave_balance_audit_changed_by_fkey(full_name, email)
    `)
    .eq('user_id', profileId)
    .order('created_at', { ascending: true })
    .limit(20)

  // Transform the data to match expected format
  const balanceHistory = (balanceHistoryRaw || []).map(item => ({
    id: item.id,
    old_value: item.old_value,
    new_value: item.new_value,
    change_reason: item.change_reason,
    created_at: item.created_at,
    changed_by: Array.isArray(item.changed_by) ? item.changed_by[0] : item.changed_by
  }))

  // Calculate current year stats
  const currentYear = new Date().getFullYear()
  const currentYearRequests = leaveRequests?.filter(req =>
    new Date(req.start_date).getFullYear() === currentYear
  ) || []

  const approvedRequests = currentYearRequests.filter(req => req.status === 'approved')
  const pendingRequests = currentYearRequests.filter(req => req.status === 'pending')
  const totalDaysUsed = approvedRequests.reduce((sum, req) => {
    // Only count paid leave towards balance usage
    if (req.type === 'paid') {
      return sum + (req.working_days || 0)
    }
    return sum
  }, 0)

  const carryForwardDays = 0 // Default since column may not exist yet
  const yearStartDate = new Date(currentYear, 0, 1).toISOString().split('T')[0]

  return {
    profile: {
      ...profile,
      carry_forward_days: carryForwardDays,
      current_year: currentYear,
      year_start_date: yearStartDate,
      team: teamData || undefined
    },
    leaveRequests: (leaveRequests || []).map(req => ({
      ...req,
      user: undefined,
      approver: undefined
    })),
    balanceHistory: balanceHistory || [],
    stats: {
      totalRequests: currentYearRequests.length,
      approvedRequests: approvedRequests.length,
      pendingRequests: pendingRequests.length,
      totalDaysUsed,
      remainingDays: (profile.annual_leave_days + carryForwardDays) - totalDaysUsed
    }
  }
}

export default async function ProfilePage({ params }: ProfilePageProps) {
  const { id } = await params
  console.log('🔍 ProfilePage: Starting with ID:', id)

  const currentUser = await getCurrentUser()
  console.log('👤 ProfilePage: Current user:', currentUser?.id, 'Role:', currentUser?.role)

  if (!currentUser) {
    console.log('❌ ProfilePage: No current user found')
    notFound()
  }

  // Check if user can view this profile
  const canViewProfile =
    currentUser.id === id ||
    currentUser.role === 'admin' ||
    currentUser.role === 'accountant' ||
    (currentUser.role === 'team_lead' || currentUser.role === 'team_leader')

  console.log('🔐 ProfilePage: Can view profile:', canViewProfile)

  if (!canViewProfile) {
    console.log('❌ ProfilePage: Permission denied for profile access')
    notFound()
  }

  console.log('📊 ProfilePage: Getting profile data...')
  const profileData = await getProfileData(id, currentUser.id)
  console.log('📊 ProfilePage: Profile data result:', !!profileData)

  if (!profileData) {
    console.log('❌ ProfilePage: No profile data found')
    notFound()
  }

  console.log('✅ ProfilePage: Rendering profile for:', profileData.profile.full_name)

  const { profile, leaveRequests, balanceHistory, stats } = profileData
  const isOwnProfile = currentUser.id === id

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Profile Header */}
      <ProfileHeader
        profile={profile}
        isOwnProfile={isOwnProfile}
        currentUser={currentUser}
      />

      <Separator />

      {/* Leave Balance - Most Important Info First */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <ProfileStats stats={stats} profile={profile} />
        <ProfileInfo profile={profile} isOwnProfile={isOwnProfile} />
      </div>

      {/* Leave History - Full Width */}
      <LeaveHistory
        leaveRequests={leaveRequests}
        balanceHistory={balanceHistory}
        profileName={profile.full_name}
      />
    </div>
  )
}