import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { HolidayManagement } from '@/components/admin/holiday-management'

export default async function HolidaysPage() {
  const user = await getCurrentUser()

  if (!user) {
    redirect('/login')
  }

  // Only admins and accountants can access this page
  if (!['admin', 'accountant'].includes(user.role)) {
    redirect('/dashboard')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Holiday Management</h1>
        <p className="text-muted-foreground">
          Manage public holidays for leave calculations
        </p>
      </div>

      <HolidayManagement />
    </div>
  )
}