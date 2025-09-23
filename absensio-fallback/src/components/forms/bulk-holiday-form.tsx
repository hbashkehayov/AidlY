'use client'

import { useState } from 'react'
import { format } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Plus, X, Save, ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

interface HolidayEntry {
  id: string
  name: string
  description: string
  date: Date | null
}

const BULGARIAN_HOLIDAYS = [
  { name: "New Year's Day", date: "01-01" },
  { name: "Liberation Day", date: "03-03" },
  { name: "Labour Day", date: "05-01" },
  { name: "St. George's Day", date: "05-06" },
  { name: "Day of Bulgarian Education", date: "05-24" },
  { name: "Unification Day", date: "09-06" },
  { name: "Independence Day", date: "09-22" },
  { name: "Christmas Eve", date: "12-24" },
  { name: "Christmas Day", date: "12-25" },
  { name: "Second Christmas Day", date: "12-26" }
]

export function BulkHolidayForm() {
  const [entries, setEntries] = useState<HolidayEntry[]>([
    {
      id: crypto.randomUUID(),
      name: '',
      description: '',
      date: null
    }
  ])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const supabase = createClient()
  const router = useRouter()

  const addEntry = () => {
    setEntries([
      ...entries,
      {
        id: crypto.randomUUID(),
        name: '',
        description: '',
        date: null
      }
    ])
  }

  const removeEntry = (id: string) => {
    if (entries.length > 1) {
      setEntries(entries.filter(entry => entry.id !== id))
    }
  }

  const updateEntry = (id: string, field: keyof HolidayEntry, value: any) => {
    setEntries(entries.map(entry =>
      entry.id === id ? { ...entry, [field]: value } : entry
    ))
  }

  const handleQuickFill = () => {
    const currentYear = selectedYear
    const bulgarianHolidays: HolidayEntry[] = BULGARIAN_HOLIDAYS.map(holiday => {
      const [month, day] = holiday.date.split('-')
      return {
        id: crypto.randomUUID(),
        name: holiday.name,
        description: 'Bulgarian public holiday',
        date: new Date(currentYear, parseInt(month) - 1, parseInt(day))
      }
    })

    setEntries(bulgarianHolidays)
  }

  const handleSubmit = async () => {
    const validEntries = entries.filter(e => e.name && e.date)
    if (validEntries.length === 0) {
      toast.error("Please fill in at least one holiday with name and date")
      return
    }

    setIsSubmitting(true)
    let successCount = 0

    try {
      // Use the existing handleAddHoliday logic for each entry
      for (const entry of validEntries) {
        const dateStr = format(entry.date!, 'yyyy-MM-dd')

        // Check if holiday already exists for this date
        const { data: existing } = await supabase
          .from('holidays')
          .select('id')
          .eq('date', dateStr)
          .single()

        if (existing) {
          toast.error(`Holiday already exists on ${dateStr}`)
          continue
        }

        // Add the holiday using existing logic
        const { error: holidayError } = await supabase
          .from('holidays')
          .insert({
            date: dateStr,
            name: entry.name.trim(),
            description: entry.description?.trim() || null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })

        if (holidayError) {
          console.error('Error adding holiday:', holidayError)
          continue
        }

        // Apply the same paid leave logic from handleAddHoliday
        const { data: affectedLeaves } = await supabase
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

        // Process affected leaves - only paid leave should be adjusted by holidays
        if (affectedLeaves && affectedLeaves.length > 0) {
          for (const leave of affectedLeaves) {
            if (leave.type !== 'paid' || !leave.user) continue

            const existingAdjustments = leave.metadata?.holiday_adjustments || []
            const alreadyProcessed = existingAdjustments.some(
              (adj: any) => adj.holiday_date === dateStr
            )

            if (alreadyProcessed) continue

            let originalWorkingDays = leave.working_days || 0
            if (existingAdjustments.length > 0 && existingAdjustments[0].original_working_days) {
              originalWorkingDays = existingAdjustments[0].original_working_days
            }

            await supabase
              .from('leave_requests')
              .update({
                metadata: {
                  ...leave.metadata,
                  holiday_adjustments: [
                    ...(leave.metadata?.holiday_adjustments || []),
                    {
                      holiday_date: dateStr,
                      holiday_name: entry.name,
                      adjustment_date: new Date().toISOString(),
                      days_refunded: 1,
                      original_working_days: originalWorkingDays,
                      leave_span_unchanged: true
                    }
                  ]
                },
                updated_at: new Date().toISOString()
              })
              .eq('id', leave.id)
          }
        }

        successCount++
      }

      if (successCount > 0) {
        toast.success(`Added ${successCount} holiday${successCount > 1 ? 's' : ''} successfully`)

        // Reset form
        setEntries([{
          id: crypto.randomUUID(),
          name: '',
          description: '',
          date: null
        }])
      }
    } catch (error) {
      toast.error("Failed to add holidays")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Add Multiple Holidays for {selectedYear}</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Add holidays that will automatically adjust paid leave days for affected employees
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="px-3 py-2 border rounded-md"
              >
                {[...Array(5)].map((_, i) => {
                  const year = new Date().getFullYear() - 1 + i
                  return (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  )
                })}
              </select>
              <Button
                variant="outline"
                onClick={handleQuickFill}
                disabled={isSubmitting}
              >
                Quick Fill Bulgarian Holidays
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 max-h-[600px] overflow-y-auto">
            {entries.map((entry, index) => (
              <Card key={entry.id} className="relative">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <Badge variant="outline" className="text-xs">
                      Holiday #{index + 1}
                    </Badge>
                    {entries.length > 1 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => removeEntry(entry.id)}
                        className="h-6 w-6 p-0"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div>
                      <Label className="text-xs">Date *</Label>
                      <Input
                        type="date"
                        value={entry.date ? format(entry.date, 'yyyy-MM-dd') : ''}
                        onChange={(e) => {
                          const newDate = e.target.value ? new Date(e.target.value) : null
                          updateEntry(entry.id, 'date', newDate)
                        }}
                        className="h-8 text-sm"
                      />
                    </div>

                    <div>
                      <Label className="text-xs">Holiday Name *</Label>
                      <Input
                        placeholder="e.g., Independence Day"
                        value={entry.name}
                        onChange={(e) => updateEntry(entry.id, 'name', e.target.value)}
                        className="h-8 text-sm"
                      />
                    </div>

                    <div>
                      <Label className="text-xs">Description</Label>
                      <Input
                        placeholder="Additional details..."
                        value={entry.description}
                        onChange={(e) => updateEntry(entry.id, 'description', e.target.value)}
                        className="h-8 text-sm"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex items-center justify-between pt-4 border-t">
            <Button
              variant="outline"
              onClick={addEntry}
              disabled={isSubmitting}
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Another Holiday
            </Button>

            <div className="text-sm text-muted-foreground">
              {entries.filter(e => e.name && e.date).length} of {entries.length} holidays ready to add
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-4 justify-between">
        <Button
          variant="outline"
          onClick={() => router.back()}
          disabled={isSubmitting}
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Calendar
        </Button>

        <Button
          onClick={handleSubmit}
          disabled={isSubmitting || entries.every(e => !e.name || !e.date)}
          className="min-w-[200px]"
        >
          {isSubmitting ? (
            'Adding Holidays...'
          ) : (
            <>
              <Save className="h-4 w-4 mr-2" />
              Add {entries.filter(e => e.name && e.date).length} Holiday{entries.filter(e => e.name && e.date).length !== 1 ? 's' : ''}
            </>
          )}
        </Button>
      </div>

      <Card className="bg-blue-50 dark:bg-blue-950/20">
        <CardContent className="p-4">
          <div className="text-sm text-blue-800 dark:text-blue-200">
            <strong>Note:</strong> Adding holidays will automatically refund paid leave days for employees who have approved leave on these dates.
            Sick leave and other leave types are not affected by holidays.
          </div>
        </CardContent>
      </Card>
    </div>
  )
}