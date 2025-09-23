'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { CheckCircle, Clock, XCircle, Calendar, TrendingUp } from 'lucide-react'

interface ProfileStatsProps {
  stats: {
    totalRequests: number
    approvedRequests: number
    pendingRequests: number
    totalDaysUsed: number
    remainingDays: number
  }
  profile: {
    annual_leave_days: number
    carry_forward_days: number
  }
}

export function ProfileStats({ stats, profile }: ProfileStatsProps) {
  const totalAvailableDays = profile.annual_leave_days + profile.carry_forward_days
  const usagePercentage = totalAvailableDays > 0 ? (stats.totalDaysUsed / totalAvailableDays) * 100 : 0
  const rejectedRequests = stats.totalRequests - stats.approvedRequests - stats.pendingRequests

  const getUsageColor = (percentage: number) => {
    if (percentage < 50) return 'bg-green-500'
    if (percentage < 80) return 'bg-yellow-500'
    return 'bg-red-500'
  }

  const getUsageStatus = (percentage: number) => {
    if (percentage < 50) return { text: 'Good', color: 'text-green-600' }
    if (percentage < 80) return { text: 'Moderate', color: 'text-yellow-600' }
    return { text: 'High Usage', color: 'text-red-600' }
  }

  const usageStatus = getUsageStatus(usagePercentage)

  return (
    <div className="space-y-6">
      {/* Leave Balance Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Calendar className="w-6 h-6" />
            Current Leave Balance
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Progress Bar */}
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Usage Progress</span>
              <span className={`font-semibold ${usageStatus.color}`}>
                {Math.round(usagePercentage)}% • {usageStatus.text}
              </span>
            </div>
            <Progress
              value={usagePercentage}
              className="h-3"
              indicatorClassName={getUsageColor(usagePercentage)}
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{stats.totalDaysUsed} used</span>
              <span>{totalAvailableDays} total</span>
            </div>
          </div>

          {/* Balance Details */}
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center p-3 bg-green-50 dark:bg-green-950/20 rounded-lg">
              <div className="text-2xl font-bold text-green-600">{stats.remainingDays}</div>
              <div className="text-xs text-muted-foreground">Days Remaining</div>
            </div>
            <div className="text-center p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
              <div className="text-2xl font-bold text-blue-600">{stats.totalDaysUsed}</div>
              <div className="text-xs text-muted-foreground">Days Used</div>
            </div>
          </div>

          {/* Carry Forward */}
          {profile.carry_forward_days > 0 && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-800">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-amber-600" />
                <span className="text-sm font-medium text-amber-800 dark:text-amber-200">
                  {profile.carry_forward_days} days carried forward from last year
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Request Statistics */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5" />
            Request Statistics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Total Requests */}
            <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-800">
              <span className="text-sm font-medium text-muted-foreground">Total Requests</span>
              <Badge variant="outline" className="font-semibold">
                {stats.totalRequests}
              </Badge>
            </div>

            {/* Approved */}
            <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-green-500" />
                <span className="text-sm font-medium text-muted-foreground">Approved</span>
              </div>
              <Badge className="bg-green-100 text-green-800 border-green-300">
                {stats.approvedRequests}
              </Badge>
            </div>

            {/* Pending */}
            <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-yellow-500" />
                <span className="text-sm font-medium text-muted-foreground">Pending</span>
              </div>
              <Badge className="bg-yellow-100 text-yellow-800 border-yellow-300">
                {stats.pendingRequests}
              </Badge>
            </div>

            {/* Rejected */}
            {rejectedRequests > 0 && (
              <div className="flex justify-between items-center py-2">
                <div className="flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-red-500" />
                  <span className="text-sm font-medium text-muted-foreground">Rejected</span>
                </div>
                <Badge className="bg-red-100 text-red-800 border-red-300">
                  {rejectedRequests}
                </Badge>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}