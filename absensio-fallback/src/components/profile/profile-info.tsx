'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CalendarDays, Clock, Users, Award } from 'lucide-react'
import { format } from 'date-fns'

interface ProfileInfoProps {
  profile: {
    id: string
    email: string
    full_name: string
    role: string
    annual_leave_days: number
    current_year: number
    year_start_date: string
    created_at: string
    team?: {
      id: string
      name: string
      description?: string
    }
  }
  isOwnProfile: boolean
}

export function ProfileInfo({ profile, isOwnProfile }: ProfileInfoProps) {
  const memberSince = format(new Date(profile.created_at), 'MMMM dd, yyyy')
  const currentLeaveYear = format(new Date(profile.year_start_date), 'MMMM dd, yyyy')

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="w-5 h-5" />
          Leave Details & History
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Leave Information */}
        <div className="space-y-4">

          <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-800">
            <span className="text-sm font-medium text-muted-foreground">Annual Leave Days</span>
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-yellow-500" />
              <span className="text-sm font-semibold">{profile.annual_leave_days} days</span>
            </div>
          </div>

          <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-800">
            <span className="text-sm font-medium text-muted-foreground">Current Leave Year</span>
            <span className="text-sm">{profile.current_year}</span>
          </div>

          <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-800">
            <span className="text-sm font-medium text-muted-foreground">Leave Year Started</span>
            <span className="text-sm">{currentLeaveYear}</span>
          </div>
        </div>

        {/* Membership Information */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground border-b pb-2">
            <Clock className="w-4 h-4" />
            Membership
          </div>

          <div className="flex justify-between items-center py-2">
            <span className="text-sm font-medium text-muted-foreground">Member Since</span>
            <span className="text-sm">{memberSince}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}