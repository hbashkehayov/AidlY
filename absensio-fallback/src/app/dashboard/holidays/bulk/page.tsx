import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { BulkHolidayForm } from '@/components/forms/bulk-holiday-form'

export default async function BulkHolidaysPage() {
  const user = await getCurrentUser()

  if (!user) {
    redirect('/login')
  }

  // Only admins and accountants can access this page
  if (!['admin', 'accountant'].includes(user.role)) {
    redirect('/dashboard/calendar')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Add Local Holidays</h1>
        <p className="text-muted-foreground">
          Add multiple Bulgarian public holidays at once. Each holiday will use the same logic as single holiday addition.
        </p>
      </div>

      <BulkHolidayForm />
    </div>
  )
}