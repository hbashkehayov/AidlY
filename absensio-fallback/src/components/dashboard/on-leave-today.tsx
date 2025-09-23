'use client'

import Link from 'next/link'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CalendarDays, Users, Briefcase, UserCheck, Calculator, Shield } from 'lucide-react'
import { format } from 'date-fns'
import { type LeaveRequest } from '@/lib/types'
import { getAvatarUrl } from '@/lib/utils'

interface OnLeaveTodayProps {
  leaves: LeaveRequest[]
}

const leaveTypeColors = {
  paid: 'bg-blue-100 text-blue-800 border-blue-200',
  unpaid: 'bg-gray-100 text-gray-800 border-gray-200',
  sick: 'bg-red-100 text-red-800 border-red-200',
  maternity: 'bg-purple-100 text-purple-800 border-purple-200',
  paternity: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  emergency: 'bg-orange-100 text-orange-800 border-orange-200',
}

const roleIcons = {
  employee: <Briefcase className="h-3 w-3" />,
  team_lead: <UserCheck className="h-3 w-3" />,
  team_leader: <UserCheck className="h-3 w-3" />,
  accountant: <Calculator className="h-3 w-3" />,
  admin: <Shield className="h-3 w-3" />,
}

export function OnLeaveToday({ leaves }: OnLeaveTodayProps) {
  // Group leaves by type for summary
  const leavesByType = leaves.reduce((acc, leave) => {
    acc[leave.type] = (acc[leave.type] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-xl font-semibold flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              Who Is Absent Today
            </CardTitle>
            <CardDescription>
              {format(new Date(), 'EEEE, MMMM d, yyyy')}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {Object.entries(leavesByType).map(([type, count]) => (
              <Badge
                key={type}
                variant="outline"
                className={leaveTypeColors[type as keyof typeof leaveTypeColors]}
              >
                {count} {type}
              </Badge>
            ))}
            {leaves.length === 0 && (
              <Badge variant="secondary" className="text-sm">
                Everyone Present
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {leaves.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <div className="flex justify-center mb-4">
              <div className="relative">
                <Users className="h-16 w-16 opacity-20" />
                <div className="absolute -bottom-1 -right-1 h-6 w-6 bg-green-500 rounded-full flex items-center justify-center">
                  <span className="text-white text-xs">✓</span>
                </div>
              </div>
            </div>
            <p className="text-sm font-medium">Full Attendance Today</p>
            <p className="text-xs mt-1 text-muted-foreground">All employees are available</p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {leaves.map((leave) => (
              <div
                key={leave.id}
                className="flex items-start space-x-3 p-3 rounded-lg border bg-card/50 hover:bg-accent/50 transition-all hover:shadow-sm"
              >
                <Link href={`/dashboard/profile/${leave.user?.id}`} className="flex-shrink-0">
                  <Avatar className="h-10 w-10 border-2 border-background hover:border-primary transition-colors cursor-pointer">
                    <AvatarImage
                      src={getAvatarUrl(leave.user?.avatar_url, leave.user?.email)}
                      alt={leave.user?.full_name}
                    />
                    <AvatarFallback className="text-xs bg-gradient-to-br from-blue-400 to-purple-600 text-white">
                      {leave.user?.full_name?.split(' ').map(n => n[0]).join('').toUpperCase() || 'U'}
                    </AvatarFallback>
                  </Avatar>
                </Link>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <Link href={`/dashboard/profile/${leave.user?.id}`}>
                        <p className="font-medium text-sm truncate hover:text-primary transition-colors cursor-pointer">
                          {leave.user?.full_name || 'Unknown User'}
                        </p>
                      </Link>
                      <p className="text-xs text-muted-foreground truncate">
                        {leave.user?.email}
                      </p>
                      {leave.user?.role && (
                        <div className="flex items-center gap-1 mt-1">
                          {roleIcons[leave.user.role as keyof typeof roleIcons]}
                          <span className="text-xs text-muted-foreground capitalize">
                            {leave.user.role.replace('_', ' ')}
                          </span>
                        </div>
                      )}
                    </div>
                    <Badge
                      variant="outline"
                      className={`text-xs ${leaveTypeColors[leave.type as keyof typeof leaveTypeColors]}`}
                    >
                      {leave.type}
                    </Badge>
                  </div>

                  <div className="mt-2 space-y-1">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="h-3 w-3" />
                      <span>
                        {leave.start_date === leave.end_date
                          ? format(new Date(leave.start_date), 'MMM d')
                          : `${format(new Date(leave.start_date), 'MMM d')} - ${format(new Date(leave.end_date), 'MMM d')}`
                        }
                      </span>
                      <span className="text-muted-foreground">
                        ({leave.working_days} {leave.working_days === 1 ? 'day' : 'days'})
                      </span>
                    </div>

                    {leave.note && (
                      <p className="text-xs text-muted-foreground italic truncate" title={leave.note}>
                        {leave.note}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}