import { getCurrentUser } from '@/lib/auth'
import { LeaveCalendar } from '@/components/calendar/leave-calendar'
import { HolidaysList } from '@/components/calendar/holidays-list'
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'
import Link from 'next/link'

export default async function CalendarPage() {
  const user = await getCurrentUser()

  if (!user) {
    return <div>Loading...</div>
  }

  // Get appropriate description based on user role
  const getDescription = () => {
    switch (user.role) {
      case 'admin':
      case 'accountant':
        return 'View all company leave requests and availability'
      case 'team_lead':
        return 'View your team\'s leave requests and availability'
      case 'employee':
      default:
        return 'View your leave requests and availability'
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Leave Calendar</h1>
          <p className="text-muted-foreground">
            {getDescription()}
          </p>
        </div>

        {/* Holiday management buttons - Only for admins and accountants */}
        {(['admin', 'accountant'].includes(user.role)) && (
          <div className="flex gap-2">
            <HolidaysList />
            <Link href="/dashboard/holidays/bulk">
              <Button className="gap-2 bg-black hover:bg-gray-800 text-white">
                <Plus className="h-4 w-4" />
                Add Local Holidays
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* Pass current user for role-based UI restrictions */}
      <LeaveCalendar currentUser={{
        id: user.id,
        role: user.role,
        full_name: user.full_name
      }} />
    </div>
  )
}