'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { LeaveRequestsTable } from '@/components/tables/leave-requests-table'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Plus, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { type User, type LeaveRequest } from '@/lib/types'

export default function RequestsPage() {
  const [user, setUser] = useState<User | null>(null)
  const [requests, setRequests] = useState<LeaveRequest[]>([])
  const [calculatedUsedDays, setCalculatedUsedDays] = useState<number>(0)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingData, setIsLoadingData] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    loadData()

    // Refresh when window regains focus (user switches back to tab)
    const handleFocus = () => loadData()
    window.addEventListener('focus', handleFocus)

    return () => {
      window.removeEventListener('focus', handleFocus)
    }
  }, [])

  const loadData = async () => {
    // Prevent concurrent loads
    if (isLoadingData) {
      return
    }

    setIsLoadingData(true)
    try {
      // Get current user
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (!authUser) return

      // Get user profile with fresh data
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .single()


      if (profile) {
        setUser(profile as User)

        // Get leave requests - oldest first
        const { data: leaveRequests } = await supabase
          .from('leave_requests')
          .select('*')
          .eq('user_id', authUser.id)
          .order('created_at', { ascending: true })

        if (leaveRequests) {
          setRequests(leaveRequests as LeaveRequest[])

          // Calculate used days from approved paid leave requests
          // Simply sum the working_days from approved paid leaves
          const currentYear = new Date().getFullYear()
          const usedDays = leaveRequests
            .filter(request => {
              // Only count approved paid leaves from the current year
              const requestYear = new Date(request.created_at).getFullYear()
              return request.status === 'approved' &&
                     request.type === 'paid' &&
                     requestYear === currentYear
            })
            .reduce((total, request) => {
              // Simply sum the working days without any adjustments
              const daysToCount = request.working_days || 0
              return total + daysToCount
            }, 0)

          setCalculatedUsedDays(usedDays)
        }
      }
    } catch (error) {
      console.error('Error loading data:', error)
    } finally {
      setIsLoading(false)
      setIsLoadingData(false)
    }
  }

  if (isLoading || !user) {
    return <div>Loading...</div>
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">My Leave Requests</h1>
          <p className="text-muted-foreground">
            View and manage your leave request history
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={loadData}
            size="lg"
            variant="outline"
            disabled={isLoadingData}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${isLoadingData ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button asChild size="lg" className="bg-gray-600 hover:bg-gray-700 text-white">
            <Link href="/dashboard/requests/new">
              <Plus className="mr-2 h-4 w-4" />
              New Leave Request
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Leave Balance</CardTitle>
            <CardDescription>
              Your current leave balance overview
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="text-center p-4 border rounded-lg">
                <div className="text-2xl font-bold text-primary">
                  {user.annual_leave_days - calculatedUsedDays}
                </div>
                <div className="text-sm text-muted-foreground">
                  Remaining Leave Days
                </div>
              </div>
              <div className="text-center p-4 border rounded-lg">
                <div className="text-2xl font-bold text-green-600">
                  {calculatedUsedDays}
                </div>
                <div className="text-sm text-muted-foreground">
                  Used Leave Days
                </div>
              </div>
              <div className="text-center p-4 border rounded-lg">
                <div className="text-2xl font-bold text-blue-600">
                  {requests.filter(r => r.status === 'pending').length}
                </div>
                <div className="text-sm text-muted-foreground">
                  Pending Requests
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <LeaveRequestsTable
          requests={requests}
          user={user}
          showActions={false}
          onRequestUpdate={loadData}
        />
      </div>
    </div>
  )
}