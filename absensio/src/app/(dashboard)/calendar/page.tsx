import { CalendarView } from '@/components/calendar/calendar-view'

export default function CalendarPage() {
  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Absence Calendar</h1>
        <p className="text-gray-600 mt-2">
          View all approved leave requests and absences in calendar format
        </p>
      </div>
      <CalendarView />
    </div>
  )
}