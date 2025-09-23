import { Calendar, Users, Clock, CheckCircle, Briefcase, CircleX, Shield } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface StatsCardsProps {
  stats: {
    totalEmployees?: number
    pendingRequests?: number
    approvedThisMonth?: number
    onLeaveToday?: number
    leaveBalance?: number
    teamMembers?: number
    approvedPaidDays?: number
    approvedUnpaidDays?: number
    approvedOtherDays?: number
  }
  userRole?: string
}

export function StatsCards({ stats, userRole }: StatsCardsProps) {
  const getCards = () => {
    switch (userRole) {
      case 'admin':
        return [
          {
            title: 'Total Employees',
            value: stats.totalEmployees || 0,
            icon: Users,
            description: 'Active employees',
          },
          {
            title: 'Pending Requests',
            value: stats.pendingRequests || 0,
            icon: Clock,
            description: 'Awaiting approval',
          },
          {
            title: 'Paid Leave Taken',
            value: stats.approvedPaidDays || 0,
            icon: Briefcase,
            description: 'Days this year',
          },
          {
            title: 'Unpaid Leave Taken',
            value: stats.approvedUnpaidDays || 0,
            icon: CircleX,
            description: 'Days this year',
          },
          {
            title: 'Other Leave Taken',
            value: stats.approvedOtherDays || 0,
            icon: Shield,
            description: 'Sick/Personal days',
          },
        ]

      case 'team_lead':
      case 'team_leader':
        return [
          {
            title: 'Team Members',
            value: stats.teamMembers || 0,
            icon: Users,
            description: 'In your team',
          },
          {
            title: 'Pending Approvals',
            value: stats.pendingRequests || 0,
            icon: Clock,
            description: 'Require your approval',
          },
          {
            title: 'Team on Leave',
            value: stats.onLeaveToday || 0,
            icon: Calendar,
            description: 'Today',
          },
          {
            title: 'Paid Leave Taken',
            value: stats.approvedPaidDays || 0,
            icon: Briefcase,
            description: 'Team days this year',
          },
          {
            title: 'Unpaid Leave Taken',
            value: stats.approvedUnpaidDays || 0,
            icon: CircleX,
            description: 'Team days this year',
          },
          {
            title: 'Other Leave Taken',
            value: stats.approvedOtherDays || 0,
            icon: Shield,
            description: 'Team sick/personal',
          },
        ]

      case 'accountant':
        return [
          {
            title: 'Employees on Leave',
            value: stats.onLeaveToday || 0,
            icon: Calendar,
            description: 'Today',
          },
          {
            title: 'Paid Leave Taken',
            value: stats.approvedPaidDays || 0,
            icon: Briefcase,
            description: 'For payroll processing',
          },
          {
            title: 'Unpaid Leave Taken',
            value: stats.approvedUnpaidDays || 0,
            icon: CircleX,
            description: 'This year',
          },
          {
            title: 'Other Leave Taken',
            value: stats.approvedOtherDays || 0,
            icon: Shield,
            description: 'Sick/Personal days',
          },
        ]

      default: // employee
        return [
          {
            title: 'Leave Balance',
            value: stats.leaveBalance || 0,
            icon: Calendar,
            description: 'Days remaining',
          },
          {
            title: 'Pending Requests',
            value: stats.pendingRequests || 0,
            icon: Clock,
            description: 'Awaiting approval',
          },
          {
            title: 'Paid Leave Taken',
            value: stats.approvedPaidDays || 0,
            icon: Briefcase,
            description: 'Days this year',
          },
          {
            title: 'Unpaid Leave Taken',
            value: stats.approvedUnpaidDays || 0,
            icon: CircleX,
            description: 'Days this year',
          },
          {
            title: 'Other Leave Taken',
            value: stats.approvedOtherDays || 0,
            icon: Shield,
            description: 'Sick/Personal days',
          },
        ]
    }
  }

  const cards = getCards()

  const getGridClasses = () => {
    switch (userRole) {
      case 'employee':
        return "grid gap-4 md:grid-cols-2 lg:grid-cols-5"
      case 'admin':
        return "grid gap-4 md:grid-cols-2 lg:grid-cols-5"
      case 'team_lead':
      case 'team_leader':
        return "grid gap-4 md:grid-cols-2 lg:grid-cols-6"
      case 'accountant':
        return "grid gap-4 md:grid-cols-2 lg:grid-cols-4"
      default:
        return "grid gap-4 md:grid-cols-2 lg:grid-cols-4"
    }
  }

  return (
    <div className={getGridClasses()}>
      {cards.map((card, index) => {
        const Icon = card.icon
        return (
          <Card key={index}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                {card.title}
              </CardTitle>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{card.value}</div>
              <p className="text-xs text-muted-foreground">
                {card.description}
              </p>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}