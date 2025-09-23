'use client'

import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { format, eachDayOfInterval, isWithinInterval, isWeekend, addDays, startOfDay } from 'date-fns'
import { AlertCircle, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { LeaveDateRangePicker } from '@/components/forms/leave-date-range-picker'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { calculateWorkingDays, calculateActualNewWorkingDays, isWorkingDay, validateLeaveDates, isMultiYearRequest, splitCrossYearRequest, type Holiday } from '@/lib/utils/working-days'
import { createClient } from '@/lib/supabase/client'
import { type LeaveType, type LeaveAttachment } from '@/lib/types'
import { FileUpload } from '@/components/ui/file-upload'

const formSchema = z.object({
  type: z.enum(['paid', 'unpaid', 'sick', 'maternity', 'paternity', 'emergency']),
  dateRange: z.object({
    from: z.date({
      message: 'Start date is required.',
    }).optional(),
    to: z.date({
      message: 'End date is required.',
    }).optional(),
  }).refine((data) => data.from && data.to, {
    message: 'Both start and end dates are required.',
  }),
  note: z.string().optional(),
}).refine((data) => {
  if (data.dateRange.from && data.dateRange.to) {
    return data.dateRange.to >= data.dateRange.from
  }
  return true
}, {
  message: 'End date cannot be earlier than start date.',
  path: ['dateRange'],
})

interface LeaveRequestFormProps {
  onSuccess?: () => void
  onCancel?: () => void
}

export function LeaveRequestForm({ onSuccess, onCancel }: LeaveRequestFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [blockedDates, setBlockedDates] = useState<Date[]>([])
  const [existingLeaves, setExistingLeaves] = useState<Array<{
    start_date: string
    end_date: string
    type: string
    status: string
  }>>([])
  const [workingDaysCount, setWorkingDaysCount] = useState<number>(0)
  const [overlappingDays, setOverlappingDays] = useState<number>(0)
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [userBalance, setUserBalance] = useState<{
    available: number
    pending: number
    used: number
  }>({ available: 0, pending: 0, used: 0 })
  const [crossYearInfo, setCrossYearInfo] = useState<{
    isMultiYear: boolean
    requests: Array<{
      year: number
      startDate: Date
      endDate: Date
      workingDays: number
      newWorkingDays: number
      overlappingDays: number
    }>
  } | null>(null)
  const [nextYearBalance, setNextYearBalance] = useState<{
    available: number
    annual: number
  }>({ available: 0, annual: 0 })
  const supabase = createClient()

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      note: '',
    },
  })

  useEffect(() => {
    fetchExistingLeaves()
    fetchUserBalance()
    fetchHolidays()
  }, [])

  // Calculate working days whenever dates change
  useEffect(() => {
    const dateRange = form.watch('dateRange')
    const startDate = dateRange?.from
    const endDate = dateRange?.to

    if (startDate && endDate) {
      const validation = validateLeaveDates(startDate, endDate, holidays)
      if (validation.valid) {
        // Check if this is a cross-year request
        const crossYear = splitCrossYearRequest(startDate, endDate, existingLeaves, holidays)
        setCrossYearInfo(crossYear)

        if (crossYear.isMultiYear) {
          // Multi-year request - sum up the working days from all years
          const totalNewDays = crossYear.requests.reduce((sum, req) => sum + req.newWorkingDays, 0)
          const totalOverlapping = crossYear.requests.reduce((sum, req) => sum + req.overlappingDays, 0)

          setWorkingDaysCount(totalNewDays)
          setOverlappingDays(totalOverlapping)

          // Fetch next year balance for validation
          fetchNextYearBalance()
        } else {
          // Single year request - use existing logic
          const actualDaysCalc = calculateActualNewWorkingDays(
            startDate,
            endDate,
            existingLeaves,
            holidays
          )

          setWorkingDaysCount(actualDaysCalc.newWorkingDays)
          setOverlappingDays(actualDaysCalc.overlappingDays)
        }
      } else {
        setWorkingDaysCount(0)
        setOverlappingDays(0)
        setCrossYearInfo(null)
        if (validation.message) {
          form.setError('dateRange', { message: validation.message })
        }
      }
    } else {
      setWorkingDaysCount(0)
      setOverlappingDays(0)
      setCrossYearInfo(null)
    }
  }, [form.watch('dateRange'), holidays, existingLeaves])

  const fetchExistingLeaves = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: leaves, error } = await supabase
      .from('leave_requests')
      .select('start_date, end_date, type, status')
      .eq('user_id', user.id)
      .in('status', ['approved', 'pending'])

    if (!error && leaves) {
      setExistingLeaves(leaves)

      // Calculate all blocked dates
      const blocked: Date[] = []
      leaves.forEach(leave => {
        const start = new Date(leave.start_date)
        const end = new Date(leave.end_date)
        const days = eachDayOfInterval({ start, end })
        blocked.push(...days)
      })
      setBlockedDates(blocked)
    }
  }

  const fetchHolidays = async () => {
    try {
      const currentYear = new Date().getFullYear()
      const nextYear = currentYear + 1

      // Fetch holidays for current and next year
      const { data: holidaysData, error } = await supabase
        .from('holidays')
        .select('date, name, is_recurring')
        .or(`date.gte.${currentYear}-01-01,date.lte.${nextYear}-12-31,is_recurring.eq.true`)
        .order('date', { ascending: true })

      if (error) {
        console.error('Error fetching holidays - Details:', {
          message: error.message,
          details: error.details,
          hint: error.hint,
          code: error.code
        })
        // Don't completely fail - just use empty holidays array
        setHolidays([])
        return
      }

      if (holidaysData && holidaysData.length > 0) {
        const formattedHolidays: Holiday[] = holidaysData.map(h => ({
          date: h.date,
          name: h.name,
          recurring: h.is_recurring || false
        }))
        setHolidays(formattedHolidays)
        console.log(`Loaded ${formattedHolidays.length} holidays`)
      } else {
        console.log('No holidays found in database')
        setHolidays([])
      }
    } catch (error) {
      console.error('Unexpected error in fetchHolidays:', error)
      setHolidays([])
    }
  }

  const fetchUserBalance = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    try {
      // Get user's profile for leave balance
      const { data: profile } = await supabase
        .from('profiles')
        .select('annual_leave_days, used_leave_days, carry_forward_days, current_year')
        .eq('id', user.id)
        .single()

      if (profile) {
        const currentYear = profile.current_year || new Date().getFullYear()

        // Get all approved paid leave requests for the current year to calculate actual used days
        const { data: approvedRequests } = await supabase
          .from('leave_requests')
          .select('working_days, start_date')
          .eq('user_id', user.id)
          .eq('type', 'paid')
          .eq('status', 'approved')
          .gte('start_date', `${currentYear}-01-01`)
          .lte('start_date', `${currentYear}-12-31`)

        // Calculate actual used days from approved requests
        const actualUsedDays = approvedRequests?.reduce((sum, req) => sum + (req.working_days || 0), 0) || 0

        // Use actual approved days instead of the potentially incorrect profile field
        // This ensures accuracy based on real approved requests
        const usedDays = actualUsedDays

        // Total available = annual days + carry forward - used days
        const totalEntitlement = (profile.annual_leave_days || 0) + (profile.carry_forward_days || 0)
        const available = totalEntitlement - usedDays

        // Get pending leave days
        const { data: pendingRequests } = await supabase
          .from('leave_requests')
          .select('working_days')
          .eq('user_id', user.id)
          .eq('type', 'paid')
          .eq('status', 'pending')

        const pendingDays = pendingRequests?.reduce((sum, req) => sum + (req.working_days || 0), 0) || 0

        setUserBalance({
          available,
          pending: pendingDays,
          used: usedDays
        })
      }
    } catch (error) {
      console.error('Error fetching balance:', error)
    }
  }

  const fetchNextYearBalance = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    try {
      // Get user's profile for next year balance (just annual days)
      const { data: profile } = await supabase
        .from('profiles')
        .select('annual_leave_days')
        .eq('id', user.id)
        .single()

      if (profile) {
        setNextYearBalance({
          available: profile.annual_leave_days || 0,
          annual: profile.annual_leave_days || 0
        })
      }
    } catch (error) {
      console.error('Error fetching next year balance:', error)
    }
  }

  const checkForCompleteOverlap = async (
    userId: string,
    startDate: Date,
    endDate: Date
  ): Promise<{ hasCompleteOverlap: boolean; actualNewDays: number }> => {

    // Get all approved leaves for this user
    const { data: existingLeaves, error } = await supabase
      .from('leave_requests')
      .select('id, start_date, end_date, type, status')
      .eq('user_id', userId)
      .eq('status', 'approved')

    if (error) {
      console.error('Error checking for overlapping leaves:', error)
      return { hasCompleteOverlap: false, actualNewDays: 0 }
    }

    // Calculate actual new working days
    const actualDaysCalc = calculateActualNewWorkingDays(
      startDate,
      endDate,
      existingLeaves || [],
      holidays
    )

    // Only block if there are truly no new working days to request
    if (actualDaysCalc.newWorkingDays === 0 && actualDaysCalc.totalWorkingDays > 0) {
      toast.warning(
        `All the working days in your selected period (${actualDaysCalc.totalWorkingDays} days) are already covered by existing approved leave. No additional leave is needed for this period.`,
        { duration: 6000 }
      )
      // Only block the request if it's completely redundant
      return { hasCompleteOverlap: true, actualNewDays: 0 }
    }

    // If there's a partial overlap, show info but ALWAYS allow the request
    if (actualDaysCalc.overlappingDays > 0 && actualDaysCalc.newWorkingDays > 0) {
      toast.info(
        `Note: ${actualDaysCalc.overlappingDays} working day(s) are already covered by approved leave. This request will add ${actualDaysCalc.newWorkingDays} new working day(s) to your leave.`,
        { duration: 6000 }
      )
    }

    return { hasCompleteOverlap: false, actualNewDays: actualDaysCalc.newWorkingDays }
  }

  const uploadFiles = async (leaveType: LeaveType, files: File[]): Promise<LeaveAttachment[]> => {
    if (files.length === 0) return []

    const formData = new FormData()
    files.forEach(file => formData.append('files', file))
    formData.append('leaveType', leaveType)

    const response = await fetch('/api/leave-requests/upload', {
      method: 'POST',
      body: formData,
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || 'Failed to upload files')
    }

    const data = await response.json()
    return data.files.map((file: any) => ({
      id: crypto.randomUUID(),
      originalName: file.originalName,
      fileName: file.fileName,
      url: file.url,
      size: file.size,
      type: file.type,
      uploadedAt: new Date().toISOString(),
    }))
  }

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    setIsLoading(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (!user) {
        toast.error('You must be logged in to submit a leave request')
        return
      }

      if (!values.dateRange.from || !values.dateRange.to) {
        toast.error('Please select both start and end dates')
        setIsLoading(false)
        return
      }

      const startDate = values.dateRange.from
      const endDate = values.dateRange.to

      // Validate that required file types have attachments
      const requiresAttachments = ['sick', 'maternity', 'paternity'].includes(values.type)
      if (requiresAttachments && uploadedFiles.length === 0) {
        toast.error(`${values.type === 'sick' ? 'Sick' : values.type === 'maternity' ? 'Maternity' : 'Paternity'} leave requires supporting documents`)
        setIsLoading(false)
        return
      }

      // Check leave balance for paid leave BEFORE submission
      if (values.type === 'paid') {
        if (crossYearInfo?.isMultiYear) {
          // Multi-year balance check
          const yearRequests = crossYearInfo.requests.map(req => ({
            year: req.year,
            working_days: req.newWorkingDays
          }))

          const { data: multiYearBalanceCheck, error: balanceError } = await supabase.rpc('check_multi_year_leave_balance', {
            p_user_id: user.id,
            p_requests: yearRequests
          })

          if (balanceError) {
            toast.error('Failed to check multi-year leave balance')
            setIsLoading(false)
            return
          }

          if (!multiYearBalanceCheck?.has_sufficient_balance) {
            const insufficientYears = multiYearBalanceCheck.year_checks?.filter((check: any) => !check.has_sufficient_balance) || []
            const yearsList = insufficientYears.map((check: any) => `${check.year}: need ${check.requested_days}, have ${check.available_balance}`).join('; ')
            toast.error(
              `Insufficient leave balance for multi-year request. ${yearsList}`,
              { duration: 7000 }
            )
            setIsLoading(false)
            return
          }
        } else {
          // Single year balance check
          const { data: balanceCheck, error: balanceError } = await supabase.rpc('check_leave_balance', {
            p_user_id: user.id,
            p_days_requested: workingDaysCount
          })

          if (balanceError) {
            toast.error('Failed to check leave balance')
            setIsLoading(false)
            return
          }

          if (!balanceCheck?.has_sufficient_balance) {
            toast.error(
              `Insufficient leave balance. Available: ${balanceCheck?.available_balance || 0} days, Requested: ${workingDaysCount} days`,
              { duration: 5000 }
            )
            setIsLoading(false)
            return
          }
        }
      }

      // Check for complete overlap and get actual new working days
      const overlapCheck = await checkForCompleteOverlap(
        user.id,
        startDate,
        endDate
      )

      if (overlapCheck.hasCompleteOverlap) {
        setIsLoading(false)
        return
      }

      // Get the actual new days (this is what we store - only days that aren't already on leave)
      const actualNewWorkingDays = overlapCheck.actualNewDays

      // This is the total working days that will be deducted
      const workingDaysToStore = actualNewWorkingDays

      // Validate that the dates are working days
      const validation = validateLeaveDates(startDate, endDate, holidays)
      if (!validation.valid) {
        toast.error(validation.message || 'Invalid date selection')
        setIsLoading(false)
        return
      }

      // Upload files if any
      let attachments: LeaveAttachment[] = []
      if (uploadedFiles.length > 0) {
        setIsUploading(true)
        try {
          attachments = await uploadFiles(values.type, uploadedFiles)
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Failed to upload files')
          setIsLoading(false)
          setIsUploading(false)
          return
        }
        setIsUploading(false)
      }

      let createdRequests: any[] = []

      if (crossYearInfo?.isMultiYear) {
        // Multi-year request - create linked requests
        const requestsData = crossYearInfo.requests.map(req => ({
          year: req.year,
          start_date: format(req.startDate, 'yyyy-MM-dd'),
          end_date: format(req.endDate, 'yyyy-MM-dd'),
          working_days: req.newWorkingDays
        }))

        const { data: linkedRequests, error } = await supabase.rpc('create_linked_leave_requests', {
          p_user_id: user.id,
          p_leave_type: values.type,
          p_requests: requestsData,
          p_note: values.note || null
        })

        if (error) {
          toast.error(`Failed to create cross-year requests: ${error.message}`)
          return
        }

        createdRequests = linkedRequests.created_requests || []

        // Update balances for each year (paid leave only)
        if (values.type === 'paid') {
          const balanceUpdates = crossYearInfo.requests.map(req => ({
            year: req.year,
            working_days: req.newWorkingDays,
            leave_type: values.type
          }))

          await supabase.rpc('update_multi_year_leave_balances', {
            p_user_id: user.id,
            p_requests: balanceUpdates
          })
        }
      } else {
        // Single year request - use existing logic
        const { data: leaveRequest, error } = await supabase
          .from('leave_requests')
          .insert({
            user_id: user.id,
            type: values.type,
            start_date: format(startDate, 'yyyy-MM-dd'),
            end_date: format(endDate, 'yyyy-MM-dd'),
            working_days: workingDaysToStore,
            note: values.note || null,
            status: values.type === 'sick' ? 'approved' : 'pending',
            metadata: {
              actual_new_days: actualNewWorkingDays,
              overlapping_days: overlappingDays,
              has_overlap: overlappingDays > 0,
              calculated_at: new Date().toISOString()
            }
          })
          .select()
          .single()

        if (error) {
          toast.error(error.message)
          return
        }

        createdRequests = [leaveRequest]
      }

      // Link uploaded documents to the leave request(s)
      if (attachments.length > 0) {
        for (const request of createdRequests) {
          const { error: linkError } = await supabase
            .from('leave_documents')
            .update({
              leave_request_id: request.id,
              start_date: request.start_date,
              end_date: request.end_date,
            })
            .in('id', attachments.map(att => att.id))

          if (linkError) {
            console.error('Error linking documents:', linkError)
            // Don't fail the entire request, just log the error
          }
        }
      }

      // Show appropriate success message
      if (crossYearInfo?.isMultiYear) {
        const totalRequests = createdRequests.length
        const totalDays = crossYearInfo.requests.reduce((sum, req) => sum + req.newWorkingDays, 0)
        toast.success(
          `Cross-year leave request submitted! Created ${totalRequests} linked requests for ${totalDays} working ${totalDays === 1 ? 'day' : 'days'} across ${totalRequests} ${totalRequests === 1 ? 'year' : 'years'}.`,
          { duration: 6000 }
        )
      } else if (overlappingDays > 0) {
        toast.success(
          `Leave request submitted! ${actualNewWorkingDays} new working ${actualNewWorkingDays === 1 ? 'day' : 'days'} added (${overlappingDays} ${overlappingDays === 1 ? 'day' : 'days'} already on leave were skipped).`,
          { duration: 5000 }
        )
      } else {
        toast.success('Leave request submitted successfully')
      }

      form.reset()
      setUploadedFiles([])
      // Reset all tracking states
      setOverlappingDays(0)
      setCrossYearInfo(null)
      setNextYearBalance({ available: 0, annual: 0 })
      onSuccess?.()
    } catch (error) {
      toast.error('An unexpected error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Submit Leave Request</CardTitle>
        <CardDescription>
          Fill out the form below to request time off
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Leave Type</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select leave type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="paid">Paid Leave</SelectItem>
                      <SelectItem value="unpaid">Unpaid Leave</SelectItem>
                      <SelectItem value="sick">Sick Leave</SelectItem>
                      <SelectItem value="maternity">Maternity Leave</SelectItem>
                      <SelectItem value="paternity">Paternity Leave</SelectItem>
                      <SelectItem value="emergency">Emergency Leave</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {existingLeaves.length > 0 && (
              <Alert className="border-yellow-200 bg-yellow-50 dark:bg-yellow-950/20">
                <AlertCircle className="h-4 w-4 text-yellow-600" />
                <AlertDescription className="text-sm">
                  <span className="font-semibold">You have existing leave requests:</span>
                  <ul className="mt-2 space-y-1">
                    {existingLeaves.slice(0, 3).map((leave, index) => (
                      <li key={index} className="text-xs">
                        • {leave.status === 'approved' ? 'Approved' : 'Pending'} {leave.type} leave from{' '}
                        {format(new Date(leave.start_date), 'MMM dd')} to{' '}
                        {format(new Date(leave.end_date), 'MMM dd, yyyy')}
                      </li>
                    ))}
                    {existingLeaves.length > 3 && (
                      <li className="text-xs text-muted-foreground">
                        • And {existingLeaves.length - 3} more...
                      </li>
                    )}
                  </ul>
                  <p className="mt-2 text-xs text-yellow-700 dark:text-yellow-400">
                    Dates marked with strikethrough are unavailable for new requests.
                  </p>
                </AlertDescription>
              </Alert>
            )}

            <FormField
              control={form.control}
              name="dateRange"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Leave Dates</FormLabel>
                  <FormControl>
                    <LeaveDateRangePicker
                      date={field.value}
                      onDateChange={(dateRange) => {
                        field.onChange(dateRange)
                      }}
                      placeholder="Select leave dates"
                      className="w-full"
                      disabled={false}
                      holidays={holidays}
                      existingLeaves={existingLeaves}
                    />
                  </FormControl>
                  <FormDescription>
                    Select the start and end dates for your leave request
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Show balance info for paid leave */}
            {form.watch('type') === 'paid' && userBalance.available !== undefined && (
              <Alert className="border-indigo-200 bg-indigo-50 dark:bg-indigo-950/20">
                <Info className="h-4 w-4 text-indigo-600" />
                <AlertDescription className="text-sm">
                  <div className="space-y-1">
                    <div className="font-medium">Your Leave Balance (Current Year)</div>
                    <div className="grid grid-cols-3 gap-2 mt-2">
                      <div>
                        <span className="text-xs text-muted-foreground">Available:</span>
                        <div className="font-semibold text-green-600">{userBalance.available.toFixed(1)} days</div>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground">Pending:</span>
                        <div className="font-semibold text-yellow-600">{userBalance.pending.toFixed(1)} days</div>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground">Used:</span>
                        <div className="font-semibold text-gray-600">{userBalance.used.toFixed(1)} days</div>
                      </div>
                    </div>
                    {workingDaysCount > 0 && (
                      <div className="mt-2 text-xs text-gray-600 dark:text-gray-400">
                        After this request: {(userBalance.available - workingDaysCount).toFixed(1)} days remaining
                      </div>
                    )}
                    {workingDaysCount > 0 && workingDaysCount > userBalance.available && (
                      <div className="mt-2 p-2 bg-red-100 dark:bg-red-950/30 rounded text-red-700 dark:text-red-300 text-xs">
                        ⚠️ Insufficient balance: You need {workingDaysCount} days but only have {userBalance.available.toFixed(1)} days available
                      </div>
                    )}
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {/* Cross-Year Request Alert */}
            {crossYearInfo?.isMultiYear && (
              <Alert className="border-purple-200 bg-purple-50 dark:bg-purple-950/20">
                <Info className="h-4 w-4 text-purple-600" />
                <AlertDescription className="text-sm">
                  <div className="space-y-3">
                    <div className="font-medium text-purple-700 dark:text-purple-300">
                      Cross-Year Request Detected
                    </div>
                    <div className="text-sm">
                      Your request spans multiple years and will be automatically split into separate linked requests:
                    </div>
                    <div className="space-y-2">
                      {crossYearInfo.requests.map((req, index) => (
                        <div key={req.year} className="flex items-center justify-between p-2 bg-purple-100 dark:bg-purple-900/30 rounded">
                          <div>
                            <span className="font-medium">Request {index + 1} ({req.year}):</span>
                            <span className="ml-2">{format(req.startDate, 'MMM d')} - {format(req.endDate, 'MMM d, yyyy')}</span>
                          </div>
                          <Badge variant="outline" className="text-purple-700 border-purple-300">
                            {req.newWorkingDays} working {req.newWorkingDays === 1 ? 'day' : 'days'}
                          </Badge>
                        </div>
                      ))}
                    </div>
                    <div className="text-xs text-purple-600 dark:text-purple-400">
                      Both requests will be linked and go through the same approval process. Balance will be deducted from each respective year.
                    </div>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {/* Multi-Year Balance Check for Paid Leave */}
            {form.watch('type') === 'paid' && crossYearInfo?.isMultiYear && (
              <Alert className="border-indigo-200 bg-indigo-50 dark:bg-indigo-950/20">
                <Info className="h-4 w-4 text-indigo-600" />
                <AlertDescription className="text-sm">
                  <div className="space-y-2">
                    <div className="font-medium">Multi-Year Balance Check</div>
                    <div className="grid grid-cols-2 gap-4">
                      {crossYearInfo.requests.map((req) => {
                        const currentYear = new Date().getFullYear()
                        const isCurrentYear = req.year === currentYear
                        const balance = isCurrentYear ? userBalance.available : nextYearBalance.available
                        const hasBalance = req.newWorkingDays <= balance

                        return (
                          <div key={req.year} className={`p-2 rounded ${hasBalance ? 'bg-green-100 dark:bg-green-950/30' : 'bg-red-100 dark:bg-red-950/30'}`}>
                            <div className="font-semibold">{req.year}</div>
                            <div className="text-xs">
                              Needed: {req.newWorkingDays} days
                            </div>
                            <div className="text-xs">
                              Available: {balance} days
                            </div>
                            {!hasBalance && (
                              <div className="text-xs text-red-600 dark:text-red-400 mt-1">
                                Insufficient balance
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {(workingDaysCount > 0 || overlappingDays > 0) && !crossYearInfo?.isMultiYear && (
              <Alert className={overlappingDays > 0 ? "border-orange-200 bg-orange-50 dark:bg-orange-950/20" : "border-blue-200 bg-blue-50 dark:bg-blue-950/20"}>
                <Info className={overlappingDays > 0 ? "h-4 w-4 text-orange-600" : "h-4 w-4 text-blue-600"} />
                <AlertDescription className="text-sm">
                  <div className="space-y-2">
                    {overlappingDays > 0 ? (
                      <>
                        <div className="font-medium text-orange-700 dark:text-orange-300">
                          Your selected range spans {overlappingDays} day(s) with existing approved leave
                        </div>
                        <div className="space-y-1">
                          <div className="text-sm">
                            • These {overlappingDays} day(s) will be automatically skipped
                          </div>
                          <div className="text-sm font-semibold">
                            • Only <strong>{workingDaysCount}</strong> new working {workingDaysCount === 1 ? 'day' : 'days'} will be added to your leave
                          </div>
                        </div>
                        <Badge variant="secondary" className="text-xs">
                          Days already on leave are not counted again
                        </Badge>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between">
                          <span>
                            <strong>{workingDaysCount}</strong> working {workingDaysCount === 1 ? 'day' : 'days'} will be requested
                          </span>
                          <Badge variant="secondary">Excludes weekends & holidays</Badge>
                        </div>
                      </>
                    )}
                    {workingDaysCount === 0 && overlappingDays > 0 && (
                      <div className="pt-2 text-orange-700 dark:text-orange-300 font-medium">
                        All working days in this period are already covered by existing leave - no new days to request
                      </div>
                    )}
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {/* File Upload Section - Only for specific leave types */}
            {form.watch('type') && ['sick', 'maternity', 'paternity'].includes(form.watch('type')) && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-medium mb-2">
                    Supporting Documents {['sick', 'maternity', 'paternity'].includes(form.watch('type')) && (
                      <span className="text-red-500">*</span>
                    )}
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    {form.watch('type') === 'sick' && 'Please upload your medical certificate or doctor\'s note'}
                    {form.watch('type') === 'maternity' && 'Please upload your medical certificate confirming pregnancy'}
                    {form.watch('type') === 'paternity' && 'Please upload birth certificate or medical certificate'}
                  </p>
                </div>
                <FileUpload
                  onFileChange={setUploadedFiles}
                  acceptedFileTypes={['image/png', 'image/jpeg', 'application/pdf', 'text/csv']}
                  maxFiles={3}
                  disabled={isLoading || isUploading}
                />
              </div>
            )}

            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Note (Optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Provide additional details about your leave request..."
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    This information helps managers understand your request better.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex gap-4">
              <Button type="submit" disabled={isLoading || isUploading} className="flex-1 bg-black hover:bg-gray-800 text-white">
                {isUploading ? 'Uploading files...' : isLoading ? 'Submitting...' : 'Submit Request'}
              </Button>
              {onCancel && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onCancel}
                  disabled={isLoading || isUploading}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}