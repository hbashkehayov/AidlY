'use client'

import { useEffect } from 'react'
import { format } from 'date-fns'
import { Calendar } from 'lucide-react'
import { type LeaveRequest } from '@/lib/types'
import { cn } from '@/lib/utils'

interface HolidayInfo {
  date: string
  name: string
  description?: string
}

interface CalendarContextMenuProps {
  isOpen: boolean
  position: { x: number; y: number }
  selectedDate: Date | null
  leaves: LeaveRequest[]
  holiday?: HolidayInfo | null
  onClose: () => void
}

export function CalendarContextMenu({
  isOpen,
  position,
  selectedDate,
  leaves,
  holiday,
  onClose
}: CalendarContextMenuProps) {

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // Don't close if clicking inside the context menu
      const target = event.target as Element
      if (target.closest('.context-menu')) {
        return
      }
      onClose()
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    if (isOpen) {
      // Use a small delay to avoid immediate closure
      setTimeout(() => {
        document.addEventListener('mousedown', handleClickOutside)
        document.addEventListener('keydown', handleEscape)
      }, 50)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen, onClose])

  if (!isOpen || !selectedDate || (leaves.length === 0 && !holiday)) {
    return null
  }

  const isHolidayOnly = holiday && leaves.length === 0
  const hasBothHolidayAndLeaves = holiday && leaves.length > 0

  const adjustedPosition = {
    x: Math.min(position.x, window.innerWidth - 240),
    y: Math.min(position.y, window.innerHeight - ((leaves.length + (holiday ? 1 : 0)) * 60 + 120))
  }

  return (
    <>
      {/* Invisible overlay to catch clicks */}
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
      />

      {/* Context Menu - Toast style */}
      <div
        className="context-menu fixed z-50 bg-white dark:bg-gray-950 border border-gray-200 dark:border-gray-800 rounded-lg shadow-lg min-w-[220px] py-2"
        style={{
          left: adjustedPosition.x,
          top: adjustedPosition.y
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3">
          <div className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-3">
            {isHolidayOnly
              ? `Holiday - ${selectedDate && format(selectedDate, 'MMMM d, yyyy')}`
              : hasBothHolidayAndLeaves
                ? `Holiday & Absences - ${selectedDate && format(selectedDate, 'MMMM d, yyyy')}`
                : `Absences on ${selectedDate && format(selectedDate, 'MMMM d, yyyy')}`
            }
          </div>

          <div className="space-y-2">
            {/* Holiday Information */}
            {holiday && (
              <div className="p-3 bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800 rounded-lg">
                <div className="flex items-start gap-2">
                  <Calendar className="h-4 w-4 text-orange-600 dark:text-orange-400 mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <div className="text-sm font-semibold text-orange-900 dark:text-orange-100">
                      {holiday.name}
                    </div>
                    {holiday.description && (
                      <div className="text-xs text-orange-700 dark:text-orange-300 mt-1">
                        {holiday.description}
                      </div>
                    )}
                    <div className="text-xs text-orange-600 dark:text-orange-400 mt-1">
                      Company Holiday
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Leave Requests */}
            {leaves.length > 0 && (
              <>
                {holiday && (
                  <div className="border-t border-gray-200 dark:border-gray-700 my-2"></div>
                )}
                {leaves.map((leave) => (
                  <div key={leave.id} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-800 rounded">
                    <div className="flex items-center gap-2">
                      <div className={cn('w-3 h-3 rounded', {
                        'bg-blue-500': leave.type === 'paid',
                        'bg-gray-500': leave.type === 'unpaid',
                        'bg-red-500': leave.type === 'sick',
                        'bg-purple-500': leave.type === 'maternity',
                        'bg-indigo-500': leave.type === 'paternity',
                        'bg-orange-500': leave.type === 'emergency'
                      })} />
                      <div>
                        <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                          {leave.user?.full_name || 'Unknown'}
                        </div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">
                          {leave.type.charAt(0).toUpperCase() + leave.type.slice(1)} leave
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">
                      {leave.working_days} {leave.working_days === 1 ? 'day' : 'days'}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  )
}