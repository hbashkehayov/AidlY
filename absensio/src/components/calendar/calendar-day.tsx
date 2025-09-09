'use client'

import { format, isWeekend } from 'date-fns'
import { bg } from 'date-fns/locale'
import { Badge } from '@/components/ui/badge'
import { 
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'

interface LeaveRequest {
  id: string
  user_id: string
  start_date: string
  end_date: string
  type: 'paid' | 'unpaid' | 'sick'
  status: 'approved'
  profiles: {
    full_name: string
    team_id: string
    teams?: {
      name: string
    }
  }
}

interface Holiday {
  date: Date
  name: string
  isSubstitute?: boolean
}

interface CalendarDayProps {
  date: Date
  leaveRequests: LeaveRequest[]
  holiday?: Holiday
  isCurrentMonth: boolean
  isToday: boolean
  getLeaveTypeColor: (type: string) => string
  getLeaveTypeLabel: (type: string) => string
}

export function CalendarDay({
  date,
  leaveRequests,
  holiday,
  isCurrentMonth,
  isToday,
  getLeaveTypeColor,
  getLeaveTypeLabel
}: CalendarDayProps) {
  const dayNumber = format(date, 'd')
  const hasLeaveRequests = leaveRequests.length > 0
  const isWeekendDay = isWeekend(date)

  const renderTooltipContent = () => {
    if (!hasLeaveRequests && !holiday) return null

    return (
      <div className="space-y-2 min-w-[200px]">
        <div className="font-semibold">
          {format(date, 'd MMMM yyyy', { locale: bg })}
        </div>
        
        {holiday && (
          <div className="border-b border-black pb-2 mb-2">
            <div className="flex items-center gap-1">
              <div className={`w-2 h-2 rounded-full bg-purple-500`}></div>
              <span className="font-medium text-purple-700">{holiday.name}</span>
            </div>
            <div className="text-xs mt-1 text-purple-600">
              {holiday.isSubstitute ? 'Substitute holiday' : 'Official holiday'}
            </div>
          </div>
        )}
        
        {leaveRequests.map((request, index) => (
          <div key={`${request.id}-${index}`} className="border-t pt-2 first:border-t-0 first:pt-0">
            <div className="font-medium">{request.profiles.full_name}</div>
            <div className="text-sm text-gray-600">
              {request.profiles.teams?.name || 'No team'}
            </div>
            <div className="text-sm">
              <Badge variant="outline" className={`text-xs ${getLeaveTypeColor(request.type)}`}>
                {getLeaveTypeLabel(request.type)}
              </Badge>
            </div>
            <div className="text-xs text-gray-500 mt-1">
              {format(new Date(request.start_date), 'd MMM', { locale: bg })} - {' '}
              {format(new Date(request.end_date), 'd MMM', { locale: bg })}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={`
              relative min-h-[80px] p-2 border border-gray-200 cursor-pointer transition-colors
              ${!isCurrentMonth ? 'bg-gray-50 text-gray-400' : isWeekendDay && !holiday ? 'bg-purple-50 hover:bg-purple-100' : 'bg-white hover:bg-gray-50'}
              ${isToday ? 'ring-2 ring-blue-500 bg-blue-50' : ''}
              ${holiday ? 'bg-purple-50 border-purple-200' : ''}
              ${hasLeaveRequests && !holiday && !isWeekendDay ? 'bg-gradient-to-br from-white to-gray-50' : ''}
            `}
          >
            {/* Day number */}
            <div className={`
              text-sm font-medium mb-1
              ${isToday ? 'text-blue-600 font-bold' : ''}
              ${!isCurrentMonth ? 'text-gray-400' : isWeekendDay ? 'text-purple-600 font-semibold' : 'text-gray-900'}
              ${holiday ? 'text-purple-700' : ''}
            `}>
              {dayNumber}
            </div>

            {/* Holiday display */}
            {holiday && (
              <div className="mb-1">
                <div className={`text-xs px-1 py-0.5 rounded border truncate ${
                  holiday.isSubstitute 
                    ? 'bg-purple-100 text-purple-700 border-purple-300 border-dashed' 
                    : 'bg-purple-100 text-purple-700 border-purple-200'
                }`}>
                  {holiday.isSubstitute ? '🔄' : '🎉'} {holiday.name.length > 15 ? holiday.name.substring(0, 15) + '...' : holiday.name}
                </div>
              </div>
            )}

            {/* Leave indicators */}
            {hasLeaveRequests && (
              <div className="space-y-1">
                {leaveRequests.slice(0, holiday ? 2 : 3).map((request, index) => (
                  <div
                    key={`${request.id}-${index}`}
                    className={`
                      text-xs px-1 py-0.5 rounded truncate
                      ${getLeaveTypeColor(request.type)}
                    `}
                    title={`${request.profiles.full_name} - ${getLeaveTypeLabel(request.type)}`}
                  >
                    {request.profiles.full_name.split(' ')[0]}
                  </div>
                ))}
                
                {/* Show "+N more" if there are more than display limit */}
                {leaveRequests.length > (holiday ? 2 : 3) && (
                  <div className="text-xs text-gray-600 px-1">
                    +{leaveRequests.length - (holiday ? 2 : 3)} more
                  </div>
                )}
              </div>
            )}

            {/* Conflict indicator for too many leaves */}
            {leaveRequests.length > 5 && (
              <div className="absolute top-1 right-1">
                <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" 
                     title="Many absences for this day" />
              </div>
            )}
          </div>
        </TooltipTrigger>
        
        {(hasLeaveRequests || holiday) && (
          <TooltipContent side="top" align="start" className="max-w-sm">
            {renderTooltipContent()}
          </TooltipContent>
        )}
      </Tooltip>
    </TooltipProvider>
  )
}