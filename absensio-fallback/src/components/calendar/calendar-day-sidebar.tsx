'use client'

import { useState, useEffect } from 'react'
import { format, getDay, parseISO, differenceInBusinessDays } from 'date-fns'
import { X, Calendar, Plus, Users, Edit, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { createClient } from '@/lib/supabase/client'
import { type LeaveRequest } from '@/lib/types'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

interface CalendarDaySidebarProps {
  selectedDate: Date | null
  isOpen: boolean
  onClose: () => void
  onHolidayAdded?: () => void
  editingLeave?: LeaveRequest | null
  onLeaveUpdated?: () => void
  onEditLeave?: (leave: LeaveRequest) => void
  currentUser?: {
    id: string
    role: string
    full_name: string
  }
}

const leaveTypeColors = {
  paid: 'bg-blue-100 text-blue-900 border-blue-200',
  unpaid: 'bg-gray-100 text-gray-900 border-gray-200',
  sick: 'bg-red-100 text-red-900 border-red-200',
  maternity: 'bg-purple-100 text-purple-900 border-purple-200',
  paternity: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  emergency: 'bg-orange-100 text-orange-900 border-orange-200',
}

export function CalendarDaySidebar({
  selectedDate,
  isOpen,
  onClose,
  onHolidayAdded,
  editingLeave,
  onLeaveUpdated,
  onEditLeave,
  currentUser
}: CalendarDaySidebarProps) {
  const [absences, setAbsences] = useState<LeaveRequest[]>([])
  const [existingHoliday, setExistingHoliday] = useState<{id: string; date: string; name: string; description?: string} | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [showHolidayForm, setShowHolidayForm] = useState(false)
  const [holidayName, setHolidayName] = useState('')
  const [holidayDescription, setHolidayDescription] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [editNote, setEditNote] = useState('')
  const [editStartDate, setEditStartDate] = useState('')
  const [editEndDate, setEditEndDate] = useState('')
  const [editLeaveType, setEditLeaveType] = useState<'paid' | 'unpaid' | 'sick' | 'maternity' | 'paternity' | 'emergency'>('paid')
  const [isUpdatingLeave, setIsUpdatingLeave] = useState(false)
  const [deletingLeaveId, setDeletingLeaveId] = useState<string | null>(null)
  const [showDeleteSection, setShowDeleteSection] = useState(false)
  const [leaveToDelete, setLeaveToDelete] = useState<LeaveRequest | null>(null)

  const supabase = createClient()

  // Helper function to check if selected date is a weekend
  const isWeekendDay = (date: Date) => {
    const dayOfWeek = getDay(date)
    return dayOfWeek === 0 || dayOfWeek === 6 // 0 = Sunday, 6 = Saturday
  }

  // Calculate working days between two dates
  const calculateWorkingDays = (startDate: string, endDate: string) => {
    const start = parseISO(startDate)
    const end = parseISO(endDate)
    return Math.max(1, differenceInBusinessDays(end, start) + 1)
  }

  useEffect(() => {
    if (selectedDate && isOpen) {
      // Only fetch absences if it's not a weekend
      if (!isWeekendDay(selectedDate)) {
        fetchAbsencesForDay()
      } else {
        setAbsences([]) // Clear absences for weekends
      }
      fetchExistingHoliday()
      setShowHolidayForm(false)
      setHolidayName('')
      setHolidayDescription('')

      // Set edit values if editing a leave
      if (editingLeave) {
        setEditNote(editingLeave.note || '')
        setEditStartDate(editingLeave.start_date)
        setEditEndDate(editingLeave.end_date)
        setEditLeaveType(editingLeave.type as any)
      } else {
        setEditNote('')
        setEditStartDate('')
        setEditEndDate('')
        setEditLeaveType('paid')
      }
    }
  }, [selectedDate, isOpen, editingLeave])

  const fetchAbsencesForDay = async () => {
    if (!selectedDate) return

    setIsLoading(true)
    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd')

      // Build query for approved leave requests for this date
      let query = supabase
        .from('leave_requests')
        .select(`
          *,
          user:profiles!leave_requests_user_id_fkey(
            id,
            full_name,
            email,
            team_id
          )
        `)
        .eq('status', 'approved')
        .lte('start_date', dateStr)
        .gte('end_date', dateStr)
        .order('created_at', { ascending: false })

      // Apply role-based filtering
      if (currentUser) {
        if (currentUser.role === 'employee') {
          // Employees see only their own leaves
          query = query.eq('user_id', currentUser.id)
        } else if (currentUser.role === 'team_lead' || currentUser.role === 'team_leader') {
          // Team leaders see only their team members' leaves
          // Get the current user's profile to find their team_id
          const { data: currentUserProfile } = await supabase
            .from('profiles')
            .select('team_id')
            .eq('id', currentUser.id)
            .single()

          if (currentUserProfile && currentUserProfile.team_id) {
            // Get all users in the same team (excluding the team leader themselves if needed)
            const { data: teamMembers } = await supabase
              .from('profiles')
              .select('id')
              .eq('team_id', currentUserProfile.team_id)

            if (teamMembers && teamMembers.length > 0) {
              const teamMemberIds = teamMembers.map(member => member.id)
              query = query.in('user_id', teamMemberIds)
            } else {
              // If no team members, set empty array and return
              setAbsences([])
              return
            }
          } else {
            // If user has no team, set empty array and return
            setAbsences([])
            return
          }
        }
        // For admins and accountants, show all approved leaves (no additional filtering)
      }

      const { data, error } = await query

      if (error) {
        toast.error("Failed to fetch absences for this day")
        return
      }

      setAbsences(data || [])
    } catch (error) {
      // Error handled
    } finally {
      setIsLoading(false)
    }
  }

  const fetchExistingHoliday = async () => {
    if (!selectedDate) return

    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd')

      const { data, error } = await supabase
        .from('holidays')
        .select('id, date, name, description')
        .eq('date', dateStr)
        .single()

      if (error && error.code !== 'PGRST116') { // PGRST116 is "not found" error
        return
      }

      setExistingHoliday(data || null)
    } catch (error) {
      setExistingHoliday(null)
    }
  }

  const handleDeleteHoliday = async () => {
    if (!existingHoliday || !selectedDate) return

    setIsDeleting(true)
    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd')

      // First, find all leave requests that were affected by this holiday
      const { data: affectedLeaves, error: fetchError } = await supabase
        .from('leave_requests')
        .select(`
          *,
          user:profiles!leave_requests_user_id_fkey(
            id,
            annual_leave_days,
            used_leave_days
          )
        `)
        .eq('status', 'approved')
        .lte('start_date', dateStr)
        .gte('end_date', dateStr)

      if (fetchError) {
        // Error fetching affected leaves
      }

      // Process restoration for affected leaves that had holiday adjustments
      let restoredCount = 0
      if (affectedLeaves && affectedLeaves.length > 0) {
        for (const leave of affectedLeaves) {
          // Check if this leave has holiday adjustments for this specific date
          const holidayAdjustments = leave.metadata?.holiday_adjustments || []
          const adjustment = holidayAdjustments.find((adj: any) => adj.holiday_date === dateStr)

          if (adjustment) {
            // We NO LONGER modify the profiles table when removing holidays
            // The adjustment tracking in leave_requests metadata is sufficient
            if (adjustment.days_refunded > 0 && leave.user && leave.type === 'paid') {
              restoredCount++
            }

            // Remove the holiday adjustment metadata
            // Note: We don't restore working_days since they were never changed
            const updatedAdjustments = holidayAdjustments.filter((adj: any) => adj.holiday_date !== dateStr)
            await supabase
              .from('leave_requests')
              .update({
                metadata: {
                  ...leave.metadata,
                  holiday_adjustments: updatedAdjustments
                },
                updated_at: new Date().toISOString()
              })
              .eq('id', leave.id)
          }
        }
      }

      // Delete the holiday
      const { error } = await supabase
        .from('holidays')
        .delete()
        .eq('id', existingHoliday.id)

      if (error) {
        toast.error("Failed to delete holiday")
        return
      }

      toast.success(`Holiday "${existingHoliday.name}" has been deleted. Holiday adjustments removed from ${restoredCount} paid leave${restoredCount !== 1 ? 's' : ''}.`)

      setExistingHoliday(null)

      // Refresh calendar
      if (onHolidayAdded) {
        onHolidayAdded()
      }
    } catch (error) {
      toast.error("An unexpected error occurred")
    } finally {
      setIsDeleting(false)
    }
  }

  const handleDeleteLeave = (leave: LeaveRequest) => {
    if (!leave) return
    setLeaveToDelete(leave)
    setShowDeleteSection(true)
    // Hide edit section when showing delete
    if (onLeaveUpdated) {
      onLeaveUpdated()  // This will clear editingLeave in parent
    }
  }

  const handleDeleteEntireLeave = async () => {
    if (!leaveToDelete) return

    setDeletingLeaveId(leaveToDelete.id)
    try {
      // Delete the entire leave request
      const { error } = await supabase
        .from('leave_requests')
        .delete()
        .eq('id', leaveToDelete.id)

      if (error) {
        toast.error("Failed to delete leave request")
        return
      }

      const holidayAdjustments = (leaveToDelete.metadata?.holiday_adjustments as any[]) || []
      const totalHolidayRefunds = holidayAdjustments.reduce((sum: number, adj: any) => sum + (adj.days_refunded || 0), 0)
      const actualDaysCharged = Math.max(0, (leaveToDelete.working_days || 0) - totalHolidayRefunds)

      toast.success(`Entire leave request deleted successfully${leaveToDelete.type === 'paid' ? `. ${actualDaysCharged} paid leave day(s) have been refunded.` : '.'}`)

      // Refresh the absences list
      await fetchAbsencesForDay()

      if (onLeaveUpdated) {
        onLeaveUpdated()
      }
    } catch (error) {
      toast.error("An unexpected error occurred")
    } finally {
      setDeletingLeaveId(null)
      setShowDeleteSection(false)
      setLeaveToDelete(null)
    }
  }

  const handleDeleteSelectedDay = async () => {
    if (!leaveToDelete || !selectedDate) return

    setDeletingLeaveId(leaveToDelete.id)
    try {
      const selectedDateStr = format(selectedDate, 'yyyy-MM-dd')
      const leaveStartStr = leaveToDelete.start_date
      const leaveEndStr = leaveToDelete.end_date

      // If it's a single day leave, delete the entire request
      if (leaveStartStr === leaveEndStr) {
        await handleDeleteEntireLeave()
        return
      }

      // If selected day is the start date, move start date forward by 1 day
      if (selectedDateStr === leaveStartStr) {
        const nextDay = new Date(selectedDate)
        nextDay.setDate(nextDay.getDate() + 1)
        const newStartDate = format(nextDay, 'yyyy-MM-dd')
        const newWorkingDays = calculateWorkingDays(newStartDate, leaveEndStr)

        const { error } = await supabase
          .from('leave_requests')
          .update({
            start_date: newStartDate,
            working_days: newWorkingDays,
            updated_at: new Date().toISOString()
          })
          .eq('id', leaveToDelete.id)

        if (error) {
          toast.error("Failed to modify leave request")
          return
        }

        toast.success("Selected day removed from leave request")
      }
      // If selected day is the end date, move end date back by 1 day
      else if (selectedDateStr === leaveEndStr) {
        const prevDay = new Date(selectedDate)
        prevDay.setDate(prevDay.getDate() - 1)
        const newEndDate = format(prevDay, 'yyyy-MM-dd')
        const newWorkingDays = calculateWorkingDays(leaveStartStr, newEndDate)

        const { error } = await supabase
          .from('leave_requests')
          .update({
            end_date: newEndDate,
            working_days: newWorkingDays,
            updated_at: new Date().toISOString()
          })
          .eq('id', leaveToDelete.id)

        if (error) {
          toast.error("Failed to modify leave request")
          return
        }

        toast.success("Selected day removed from leave request")
      }
      // If selected day is in the middle, split the leave into two separate requests
      else {
        const dayBefore = new Date(selectedDate)
        dayBefore.setDate(dayBefore.getDate() - 1)
        const dayAfter = new Date(selectedDate)
        dayAfter.setDate(dayAfter.getDate() + 1)

        const endFirstLeave = format(dayBefore, 'yyyy-MM-dd')
        const startSecondLeave = format(dayAfter, 'yyyy-MM-dd')

        const firstLeaveWorkingDays = calculateWorkingDays(leaveStartStr, endFirstLeave)
        const secondLeaveWorkingDays = calculateWorkingDays(startSecondLeave, leaveEndStr)

        // Update the original leave to end the day before selected day
        const { error: updateError } = await supabase
          .from('leave_requests')
          .update({
            end_date: endFirstLeave,
            working_days: firstLeaveWorkingDays,
            updated_at: new Date().toISOString()
          })
          .eq('id', leaveToDelete.id)

        if (updateError) {
          toast.error("Failed to modify leave request")
          return
        }

        // Create a new leave request for the period after selected day
        const { error: insertError } = await supabase
          .from('leave_requests')
          .insert({
            user_id: leaveToDelete.user_id,
            type: leaveToDelete.type,
            start_date: startSecondLeave,
            end_date: leaveEndStr,
            working_days: secondLeaveWorkingDays,
            status: leaveToDelete.status,
            approver_id: leaveToDelete.approver_id,
            approved_at: leaveToDelete.approved_at,
            note: leaveToDelete.note,
            metadata: leaveToDelete.metadata
          })

        if (insertError) {
          toast.error("Failed to create second leave request")
          return
        }

        toast.success("Selected day removed from leave request (split into two separate requests)")
      }

      // Refresh the absences list
      await fetchAbsencesForDay()

      if (onLeaveUpdated) {
        onLeaveUpdated()
      }
    } catch (error) {
      toast.error("An unexpected error occurred")
    } finally {
      setDeletingLeaveId(null)
      setShowDeleteSection(false)
      setLeaveToDelete(null)
    }
  }

  const handleUpdateLeave = async () => {
    if (!editingLeave) return

    // Validate dates
    if (new Date(editStartDate) > new Date(editEndDate)) {
      toast.error("Invalid dates: End date must be after start date")
      return
    }

    setIsUpdatingLeave(true)
    try {
      // Calculate new working days
      const newWorkingDays = calculateWorkingDays(editStartDate, editEndDate)
      const originalWorkingDays = editingLeave.working_days || 0

      // We NO LONGER modify the profiles table when updating leaves
      // The frontend calculates used days from the leave_requests table
      const typeChanged = editingLeave.type !== editLeaveType
      const daysChanged = originalWorkingDays !== newWorkingDays

      // Still check if user has enough leave days when changing to paid
      if (editLeaveType === 'paid' && (typeChanged || daysChanged)) {
        const { data: userProfile } = await supabase
          .from('profiles')
          .select('annual_leave_days')
          .eq('id', editingLeave.user_id)
          .single()

        // Calculate current used days from leave requests
        const { data: allLeaves } = await supabase
          .from('leave_requests')
          .select('*')
          .eq('user_id', editingLeave.user_id)
          .eq('status', 'approved')
          .eq('type', 'paid')

        const currentYear = new Date().getFullYear()
        const currentUsedDays = allLeaves
          ?.filter(req => new Date(req.created_at).getFullYear() === currentYear && req.id !== editingLeave.id)
          ?.reduce((total, req) => {
            const adjustments = req.metadata?.holiday_adjustments || []
            const refunds = adjustments.reduce((sum: number, adj: any) => sum + (adj.days_refunded || 0), 0)
            return total + Math.max(0, (req.working_days || 0) - refunds)
          }, 0) || 0

        const projectedUsedDays = currentUsedDays + newWorkingDays

        if (userProfile && projectedUsedDays > userProfile.annual_leave_days) {
          toast.error(`Insufficient leave balance: This would exceed available leave days. Available: ${userProfile.annual_leave_days - currentUsedDays}, Required: ${newWorkingDays}`)
          setIsUpdatingLeave(false)
          return
        }
      }

      // Update the leave request
      const { error } = await supabase
        .from('leave_requests')
        .update({
          type: editLeaveType,
          start_date: editStartDate,
          end_date: editEndDate,
          working_days: newWorkingDays,
          note: editNote.trim() || null,
          updated_at: new Date().toISOString()
        })
        .eq('id', editingLeave.id)

      if (error) {
        toast.error("Failed to update leave request")
        return
      }

      let changesSummary = []
      if (typeChanged) changesSummary.push(`Type changed to ${editLeaveType}`)
      if (daysChanged) changesSummary.push(`Duration changed to ${newWorkingDays} days`)
      if (editingLeave.start_date !== editStartDate || editingLeave.end_date !== editEndDate) {
        changesSummary.push(`Dates updated`)
      }

      toast.success(`Leave request updated successfully${changesSummary.length > 0 ? ': ' + changesSummary.join(', ') : ''}`)

      if (onLeaveUpdated) {
        onLeaveUpdated()
      }
    } catch (error) {
      toast.error("An unexpected error occurred")
    } finally {
      setIsUpdatingLeave(false)
    }
  }

  const handleAddHoliday = async () => {
    if (!selectedDate || !holidayName.trim()) {
      toast.error("Please enter a holiday name")
      return
    }

    if (existingHoliday) {
      toast.error("This day already has a holiday. Please delete the existing holiday first.")
      return
    }

    setIsSubmitting(true)
    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd')

      // First, add the holiday to the holidays table
      const { error: holidayError } = await supabase
        .from('holidays')
        .insert({
          date: dateStr,
          name: holidayName.trim(),
          description: holidayDescription.trim() || null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })

      if (holidayError) {
        toast.error("Failed to add holiday")
        return
      }

      // Find all approved leave requests that include this date
      const { data: affectedLeaves, error: fetchError } = await supabase
        .from('leave_requests')
        .select(`
          *,
          user:profiles!leave_requests_user_id_fkey(
            id,
            annual_leave_days,
            used_leave_days
          )
        `)
        .eq('status', 'approved')
        .lte('start_date', dateStr)
        .gte('end_date', dateStr)

      if (fetchError) {
        // Error fetching affected leaves
      }

      // Process affected leaves - only paid leave should be adjusted by holidays
      let affectedPaidLeaves = 0
      const processedUsers = new Set<string>() // Track users we've already refunded

      if (affectedLeaves && affectedLeaves.length > 0) {
        for (const leave of affectedLeaves) {
          // Only adjust paid leave - sick leave, unpaid leave, etc. are not affected by holidays
          if (leave.type !== 'paid' || !leave.user) {
            continue
          }

          // Check if this holiday was already processed for this leave to prevent double-processing
          const existingAdjustments = leave.metadata?.holiday_adjustments || []
          const alreadyProcessed = existingAdjustments.some(
            (adj: any) => adj.holiday_date === dateStr
          )

          if (alreadyProcessed) {
            continue
          }

          // Get the TRUE original working days (before any adjustments)
          const previousAdjustments = leave.metadata?.holiday_adjustments || []
          let originalWorkingDays = leave.working_days || 0

          // If there are previous adjustments, the original is stored there
          if (previousAdjustments.length > 0 && previousAdjustments[0].original_working_days) {
            originalWorkingDays = previousAdjustments[0].original_working_days
          }

          const userId = leave.user.id

          // For approved leaves, we NO LONGER modify the profiles table used_leave_days
          // Instead, we only track the holiday adjustment in the leave_requests metadata
          // The frontend will calculate the actual used days from the leave_requests table
          if (leave.status === 'approved' && !processedUsers.has(userId)) {
            // Mark this user as processed so we don't count them twice
            processedUsers.add(userId)
          }

          // Update the leave request metadata to track the holiday adjustment
          // Note: We don't change working_days because the leave span remains the same
          // Always mark 1 day as refunded for paid leaves that overlap with the holiday
          await supabase
            .from('leave_requests')
            .update({
              metadata: {
                ...leave.metadata,
                holiday_adjustments: [
                  ...(leave.metadata?.holiday_adjustments || []),
                  {
                    holiday_date: dateStr,
                    holiday_name: holidayName,
                    adjustment_date: new Date().toISOString(),
                    days_refunded: 1, // Always refund 1 day per holiday for paid leaves
                    original_working_days: originalWorkingDays,
                    leave_span_unchanged: true
                  }
                ]
              },
              updated_at: new Date().toISOString()
            })
            .eq('id', leave.id)

          affectedPaidLeaves++
        }

      }

      // Count how many were approved vs pending for better messaging
      const approvedCount = affectedLeaves?.filter(leave => leave.type === 'paid' && leave.status === 'approved').length || 0
      const pendingCount = affectedPaidLeaves - approvedCount

      if (affectedPaidLeaves > 0) {
        let message = `Holiday "${holidayName}" added successfully.`
        if (approvedCount > 0) {
          message += ` ${approvedCount} approved paid leave${approvedCount > 1 ? 's' : ''} will have 1 day adjustment applied.`
        }
        if (pendingCount > 0) {
          message += ` ${pendingCount} pending paid leave${pendingCount > 1 ? 's' : ''} will be adjusted upon approval.`
        }
        toast.success(message)
      } else {
        toast.success(`Holiday "${holidayName}" added successfully.`)
      }

      // Reset form and refresh data
      setHolidayName('')
      setHolidayDescription('')
      setShowHolidayForm(false)
      await fetchAbsencesForDay()
      await fetchExistingHoliday()

      // Notify parent to refresh calendar
      if (onHolidayAdded) {
        onHolidayAdded()
      }
    } catch (error) {
      toast.error("An unexpected error occurred")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!selectedDate) return null

  return (
    <>
      {/* Overlay */}
      <div
        className={cn(
          "fixed inset-0 bg-black/50 transition-opacity z-40",
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={onClose}
      />

      {/* Sidebar */}
      <div
        className={cn(
          "fixed top-0 right-0 h-full w-[28rem] bg-background shadow-xl transition-transform z-50 overflow-y-auto",
          isOpen ? "translate-x-0" : "translate-x-full"
        )}
      >
        <div className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              <h2 className="text-xl font-semibold">
                {format(selectedDate, 'EEEE, MMMM d, yyyy')}
              </h2>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="rounded-full"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* Delete Leave Section - Show when deleting a leave */}
          {showDeleteSection && leaveToDelete && selectedDate && (
            <Card className="mb-6 border-red-200 dark:border-red-800 animate-in slide-in-from-top-2 duration-300">
              <CardHeader className="bg-red-50 dark:bg-red-950/20">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2 text-red-900 dark:text-red-100">
                    <Trash2 className="h-4 w-4" />
                    Delete Leave Request
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setShowDeleteSection(false)
                      setLeaveToDelete(null)
                    }}
                    className="rounded-full h-6 w-6"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-4">
                <div className="space-y-4">
                  <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-sm">
                        {leaveToDelete.user?.full_name || 'Unknown'}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-xs",
                          leaveTypeColors[leaveToDelete.type as keyof typeof leaveTypeColors]
                        )}
                      >
                        {leaveToDelete.type}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Leave period: {format(new Date(leaveToDelete.start_date), 'MMM d')} - {format(new Date(leaveToDelete.end_date), 'MMM d')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Selected day: {format(selectedDate, 'EEEE, MMM d, yyyy')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Working days: {leaveToDelete.working_days}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <Button
                      onClick={handleDeleteSelectedDay}
                      disabled={deletingLeaveId === leaveToDelete.id}
                      className="w-full bg-orange-600 hover:bg-orange-700 text-white transition-all duration-200"
                    >
                      {deletingLeaveId === leaveToDelete.id ? 'Processing...' : 'Delete Only Selected Day'}
                    </Button>

                    <div className="text-xs text-muted-foreground text-center">
                      This will remove only the selected day ({format(selectedDate, 'MMM d')}) from the leave request.
                      {leaveToDelete.start_date !== leaveToDelete.end_date && (
                        <span> The leave request may be split into separate requests if needed.</span>
                      )}
                    </div>

                    <Button
                      onClick={handleDeleteEntireLeave}
                      disabled={deletingLeaveId === leaveToDelete.id}
                      className="w-full bg-black hover:bg-gray-800 text-white font-medium transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98]"
                    >
                      {deletingLeaveId === leaveToDelete.id ? 'Deleting...' : 'Delete Entire Leave Request'}
                    </Button>

                    <div className="text-xs text-muted-foreground text-center">
                      This will permanently delete the entire leave request ({format(new Date(leaveToDelete.start_date), 'MMM d')} - {format(new Date(leaveToDelete.end_date), 'MMM d')}).
                      {leaveToDelete.type === 'paid' && ' Paid leave days will be refunded.'}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setShowDeleteSection(false)
                        setLeaveToDelete(null)
                      }}
                      disabled={deletingLeaveId === leaveToDelete.id}
                      className="flex-1"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Edit Leave Section - Show when editing a leave */}
          {editingLeave && !showDeleteSection && (
            <Card className="mb-6 border-blue-200 dark:border-blue-800">
              <CardHeader className="bg-blue-50 dark:bg-blue-950/20">
                <CardTitle className="text-base flex items-center gap-2 text-blue-900 dark:text-blue-100">
                  <Edit className="h-4 w-4" />
                  Editing Leave Request
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <div className="space-y-4">
                  <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-sm">
                        {editingLeave.user?.full_name || 'Unknown'}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-xs",
                          leaveTypeColors[editingLeave.type as keyof typeof leaveTypeColors]
                        )}
                      >
                        {editingLeave.type}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {format(new Date(editingLeave.start_date), 'MMM d')} - {format(new Date(editingLeave.end_date), 'MMM d')}
                      {' '}({editingLeave.working_days} working {editingLeave.working_days === 1 ? 'day' : 'days'})
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="edit-start-date">Start Date</Label>
                      <Input
                        id="edit-start-date"
                        type="date"
                        value={editStartDate}
                        onChange={(e) => setEditStartDate(e.target.value)}
                        disabled={isUpdatingLeave}
                      />
                    </div>
                    <div>
                      <Label htmlFor="edit-end-date">End Date</Label>
                      <Input
                        id="edit-end-date"
                        type="date"
                        value={editEndDate}
                        onChange={(e) => setEditEndDate(e.target.value)}
                        disabled={isUpdatingLeave}
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="edit-leave-type">Leave Type</Label>
                    <Select
                      value={editLeaveType}
                      onValueChange={(value: any) => setEditLeaveType(value)}
                      disabled={isUpdatingLeave}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select leave type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="paid">Paid Leave</SelectItem>
                        <SelectItem value="unpaid">Unpaid Leave</SelectItem>
                        <SelectItem value="sick">Sick Leave</SelectItem>
                        <SelectItem value="maternity">Maternity Leave</SelectItem>
                        <SelectItem value="paternity">Paternity Leave</SelectItem>
                        <SelectItem value="emergency">Emergency Leave</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="edit-note">Note (Optional)</Label>
                    <Textarea
                      id="edit-note"
                      placeholder="Add a note to this leave request..."
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      disabled={isUpdatingLeave}
                      rows={3}
                    />
                  </div>

                  {editStartDate && editEndDate && (
                    <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-lg">
                      <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        Working Days: {calculateWorkingDays(editStartDate, editEndDate)}
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button
                      onClick={handleUpdateLeave}
                      disabled={isUpdatingLeave}
                      className="flex-1"
                    >
                      {isUpdatingLeave ? 'Saving...' : 'Save Changes'}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        if (onLeaveUpdated) onLeaveUpdated()
                      }}
                      disabled={isUpdatingLeave}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Absences Section - Only show for non-weekend days */}
          {selectedDate && !isWeekendDay(selectedDate) && (
            <Card className={cn(
              "mb-6",
              existingHoliday && "opacity-80 bg-gray-50/50 dark:bg-gray-900/30"
            )}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className={cn(
                    "text-base flex items-center gap-2",
                    existingHoliday && "text-gray-600 dark:text-gray-300"
                  )}>
                    <Users className="h-4 w-4" />
                    {existingHoliday ? "Who could have been absent today" : "Absences Today"}
                  </CardTitle>
                  <Badge
                    variant="secondary"
                    className={cn(
                      existingHoliday && "opacity-75 bg-gray-200 dark:bg-gray-600"
                    )}
                  >
                    {absences.length} {absences.length === 1 ? 'person' : 'people'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="text-sm text-muted-foreground">Loading...</div>
                ) : absences.length > 0 ? (
                  <div className="space-y-3">
                    {absences.map((absence) => (
                      <div
                        key={absence.id}
                        className={cn(
                          "p-3 border rounded-lg space-y-2",
                          existingHoliday && "opacity-70 border-gray-200 dark:border-gray-700 bg-gray-50/30 dark:bg-gray-800/30"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <span className={cn(
                              "font-medium",
                              existingHoliday && "text-gray-600 dark:text-gray-300"
                            )}>
                              {absence.user?.full_name || 'Unknown'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-xs",
                                leaveTypeColors[absence.type as keyof typeof leaveTypeColors],
                                existingHoliday && "opacity-70"
                              )}
                            >
                              {absence.type}
                            </Badge>
                            {/* Edit/Delete buttons - Role based restrictions */}
                            {!existingHoliday && currentUser && (
                              // Admins can edit/delete any approved leave
                              currentUser.role === 'admin' ||
                              // Team leads can edit/delete team member approved leaves
                              currentUser.role === 'team_lead' ||
                              currentUser.role === 'team_leader'
                              // Employees cannot edit/delete approved leaves (removed employee permission)
                            ) && (
                              <div className="flex items-center gap-1">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setShowDeleteSection(false)  // Hide delete section when editing
                                    setLeaveToDelete(null)
                                    onEditLeave?.(absence)
                                  }}
                                  className="h-6 w-6 p-0 text-blue-600 hover:text-blue-800 hover:bg-blue-100"
                                  disabled={editingLeave?.id === absence.id}
                                  title="Edit leave request"
                                >
                                  <Edit className="h-3 w-3" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleDeleteLeave(absence)}
                                  className="h-6 w-6 p-0 text-red-600 hover:text-red-800 hover:bg-red-100"
                                  disabled={deletingLeaveId === absence.id}
                                  title="Delete leave request"
                                >
                                  {deletingLeaveId === absence.id ? (
                                    <div className="h-3 w-3 animate-spin rounded-full border border-red-600 border-t-transparent"></div>
                                  ) : (
                                    <Trash2 className="h-3 w-3" />
                                  )}
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className={cn(
                          "text-xs text-muted-foreground",
                          existingHoliday && "text-gray-500 dark:text-gray-400"
                        )}>
                          {format(new Date(absence.start_date), 'MMM d')} - {format(new Date(absence.end_date), 'MMM d')}
                          {' '}({absence.working_days} working {absence.working_days === 1 ? 'day' : 'days'})
                        </div>
                        {absence.note && (
                          <div className={cn(
                            "text-xs text-muted-foreground italic",
                            existingHoliday && "text-gray-500 dark:text-gray-400"
                          )}>
                            {absence.note}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={cn(
                    "text-sm text-muted-foreground",
                    existingHoliday && "text-gray-500 dark:text-gray-400"
                  )}>
                    {existingHoliday ? "No one would have been absent" : "No absences on this day"}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Holiday Management Section */}
          {/* Holiday Management - Only for Admins and Accountants */}
          {currentUser && ['admin', 'accountant'].includes(currentUser.role) && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Holiday Management</CardTitle>
                  {!existingHoliday && !showHolidayForm && (
                    <Button
                      size="sm"
                      onClick={() => setShowHolidayForm(true)}
                      className="gap-2"
                    >
                      <Plus className="h-4 w-4" />
                      Add Holiday
                    </Button>
                  )}
                </div>
              </CardHeader>
            <CardContent>
              {existingHoliday ? (
                /* Display existing holiday */
                <div className="space-y-4">
                  <div className="p-4 bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800 rounded-lg">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h3 className="font-semibold text-orange-900 dark:text-orange-100 mb-1">
                          {existingHoliday.name}
                        </h3>
                        {existingHoliday.description && (
                          <p className="text-sm text-orange-700 dark:text-orange-300 mb-3">
                            {existingHoliday.description}
                          </p>
                        )}
                        <div className="flex items-center gap-2 text-xs text-orange-600 dark:text-orange-400">
                          <Calendar className="h-3 w-3" />
                          {format(selectedDate!, 'EEEE, MMMM d, yyyy')}
                        </div>
                      </div>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDeleteHoliday}
                    disabled={isDeleting}
                    className="w-full bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white border-gray-700 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600 dark:border-gray-600"
                  >
                    {isDeleting ? 'Deleting...' : 'Delete Holiday'}
                  </Button>

                  <div className="text-xs text-muted-foreground bg-blue-50 dark:bg-blue-950/20 p-2 rounded">
                    Note: Deleting this holiday will restore any paid leave days that were refunded when the holiday was created. This will also fix any sick leave or other leave types that were incorrectly adjusted.
                  </div>
                </div>
              ) : showHolidayForm ? (
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="holiday-name">Holiday Name *</Label>
                    <Input
                      id="holiday-name"
                      placeholder="e.g., Christmas Day"
                      value={holidayName}
                      onChange={(e) => setHolidayName(e.target.value)}
                      disabled={isSubmitting}
                    />
                  </div>
                  <div>
                    <Label htmlFor="holiday-description">Description (optional)</Label>
                    <Textarea
                      id="holiday-description"
                      placeholder="Additional details about this holiday..."
                      value={holidayDescription}
                      onChange={(e) => setHolidayDescription(e.target.value)}
                      disabled={isSubmitting}
                      rows={3}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleAddHoliday}
                      disabled={isSubmitting || !holidayName.trim()}
                      className="flex-1"
                    >
                      {isSubmitting ? 'Adding...' : 'Add Holiday'}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setShowHolidayForm(false)
                        setHolidayName('')
                        setHolidayDescription('')
                      }}
                      disabled={isSubmitting}
                    >
                      Cancel
                    </Button>
                  </div>
                  {absences.some(a => a.type === 'paid') && (
                    <div className="text-xs text-muted-foreground bg-blue-50 dark:bg-blue-950/20 p-2 rounded">
                      Note: Adding a holiday will automatically refund paid leave days for affected employees. Sick leave and other leave types are not affected by holidays.
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-sm text-muted-foreground">
                  You can declare this day as a company holiday. This will refund any paid leave days for employees who have approved leave on this date. Sick leave and other leave types are not affected by holidays.
                </div>
              )}
            </CardContent>
          </Card>
          )}
        </div>
      </div>

    </>
  )
}