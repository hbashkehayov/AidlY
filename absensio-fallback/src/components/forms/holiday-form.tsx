'use client'

import { useState } from 'react'
import { format } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CalendarIcon, Plus, Trash2, Save } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Holiday } from '@/lib/types'

interface HolidayEntry {
  id: string
  name: string
  local_name: string
  date: Date | null
  is_global: boolean
}

interface HolidayFormProps {
  year: number
  onSubmit: (holidays: Partial<Holiday>[]) => Promise<void>
  onCancel?: () => void
}

const BULGARIAN_HOLIDAYS = [
  { name: "New Year's Day", local_name: "Нова година", typical_date: "01-01" },
  { name: "Liberation Day", local_name: "Освобождение на България", typical_date: "03-03" },
  { name: "Easter Monday", local_name: "Великден", typical_date: null }, // Variable
  { name: "Labour Day", local_name: "Ден на труда", typical_date: "05-01" },
  { name: "St. George's Day", local_name: "Гергьовден", typical_date: "05-06" },
  { name: "Day of Bulgarian Education", local_name: "Ден на българската просвета", typical_date: "05-24" },
  { name: "Unification Day", local_name: "Ден на Съединението", typical_date: "09-06" },
  { name: "Independence Day", local_name: "Ден на независимостта", typical_date: "09-22" },
  { name: "Christmas Eve", local_name: "Бъдни вечер", typical_date: "12-24" },
  { name: "Christmas Day", local_name: "Коледа", typical_date: "12-25" },
  { name: "Second Christmas Day", local_name: "Коледа (втори ден)", typical_date: "12-26" }
]

export function HolidayForm({ year, onSubmit, onCancel }: HolidayFormProps) {
  const [entries, setEntries] = useState<HolidayEntry[]>([
    {
      id: crypto.randomUUID(),
      name: '',
      local_name: '',
      date: null,
      is_global: true
    }
  ])
  const [isSubmitting, setIsSubmitting] = useState(false)

  const addEntry = () => {
    setEntries([
      ...entries,
      {
        id: crypto.randomUUID(),
        name: '',
        local_name: '',
        date: null,
        is_global: true
      }
    ])
  }

  const removeEntry = (id: string) => {
    setEntries(entries.filter(entry => entry.id !== id))
  }

  const updateEntry = (id: string, field: keyof HolidayEntry, value: any) => {
    setEntries(entries.map(entry =>
      entry.id === id ? { ...entry, [field]: value } : entry
    ))
  }

  const handleQuickFill = (id: string, holiday: typeof BULGARIAN_HOLIDAYS[0]) => {
    const entry = entries.find(e => e.id === id)
    if (!entry) return

    const updates: Partial<HolidayEntry> = {
      name: holiday.name,
      local_name: holiday.local_name
    }

    if (holiday.typical_date) {
      const [month, day] = holiday.typical_date.split('-')
      updates.date = new Date(year, parseInt(month) - 1, parseInt(day))
    }

    setEntries(entries.map(e =>
      e.id === id ? { ...e, ...updates } : e
    ))
  }

  const handleSubmit = async () => {
    // Validate entries
    const validEntries = entries.filter(entry =>
      entry.name && entry.date
    )

    if (validEntries.length === 0) {
      return
    }

    setIsSubmitting(true)
    try {
      const holidays: Partial<Holiday>[] = validEntries.map(entry => ({
        name: entry.name,
        local_name: entry.local_name || entry.name,
        date: format(entry.date!, 'yyyy-MM-dd'),
        year: year,
        country_code: 'BG',
        is_global: entry.is_global,
        is_fixed: true,
        holiday_type: 'public'
      }))

      await onSubmit(holidays)

      // Reset form
      setEntries([{
        id: crypto.randomUUID(),
        name: '',
        local_name: '',
        date: null,
        is_global: true
      }])
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-muted-foreground">
          Add holidays for year {year}. You can add multiple holidays at once.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addEntry}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add Another Holiday
        </Button>
      </div>

      <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
        {entries.map((entry, index) => (
          <Card key={entry.id} className="relative">
            <CardContent className="pt-6">
              <div className="absolute top-2 right-2 flex items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  Holiday #{index + 1}
                </Badge>
                {entries.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeEntry(entry.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>

              <div className="space-y-4">
                {/* Quick fill dropdown */}
                <div>
                  <Label>Quick Fill (Bulgarian Holidays)</Label>
                  <Select onValueChange={(value) => {
                    const holiday = BULGARIAN_HOLIDAYS.find(h => h.name === value)
                    if (holiday) handleQuickFill(entry.id, holiday)
                  }}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a common holiday" />
                    </SelectTrigger>
                    <SelectContent>
                      {BULGARIAN_HOLIDAYS.map(holiday => (
                        <SelectItem key={holiday.name} value={holiday.name}>
                          {holiday.name} ({holiday.local_name})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Holiday Name */}
                  <div>
                    <Label htmlFor={`name-${entry.id}`}>
                      Holiday Name (English) <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id={`name-${entry.id}`}
                      placeholder="e.g., Independence Day"
                      value={entry.name}
                      onChange={(e) => updateEntry(entry.id, 'name', e.target.value)}
                    />
                  </div>

                  {/* Local Name */}
                  <div>
                    <Label htmlFor={`local-${entry.id}`}>
                      Local Name (Bulgarian)
                    </Label>
                    <Input
                      id={`local-${entry.id}`}
                      placeholder="e.g., Ден на независимостта"
                      value={entry.local_name}
                      onChange={(e) => updateEntry(entry.id, 'local_name', e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Date Picker */}
                  <div>
                    <Label>
                      Date <span className="text-red-500">*</span>
                    </Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            'w-full justify-start text-left font-normal',
                            !entry.date && 'text-muted-foreground'
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {entry.date ? format(entry.date, 'dd MMMM yyyy') : 'Select date'}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={entry.date || undefined}
                          onSelect={(date) => updateEntry(entry.id, 'date', date)}
                          disabled={(date) => date.getFullYear() !== year}
                          initialFocus
                          defaultMonth={new Date(year, 0)}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Holiday Scope */}
                  <div>
                    <Label htmlFor={`scope-${entry.id}`}>
                      Holiday Scope
                    </Label>
                    <Select
                      value={entry.is_global ? 'national' : 'regional'}
                      onValueChange={(value) => updateEntry(entry.id, 'is_global', value === 'national')}
                    >
                      <SelectTrigger id={`scope-${entry.id}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="national">National Holiday</SelectItem>
                        <SelectItem value="regional">Regional Holiday</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {entries.length === 0 && (
        <div className="text-center py-8 border rounded-lg">
          <p className="text-muted-foreground mb-4">No holidays added yet</p>
          <Button type="button" onClick={addEntry}>
            <Plus className="mr-2 h-4 w-4" />
            Add First Holiday
          </Button>
        </div>
      )}

      <div className="flex gap-4 justify-end pt-4 border-t">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
        )}
        <Button
          onClick={handleSubmit}
          disabled={isSubmitting || entries.every(e => !e.name || !e.date)}
        >
          {isSubmitting ? (
            <>Saving...</>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              Save {entries.filter(e => e.name && e.date).length} Holiday(s)
            </>
          )}
        </Button>
      </div>
    </div>
  )
}