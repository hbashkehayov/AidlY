'use client'

import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DateRangePicker, dateRangePresets } from '@/components/ui/date-range-picker'
import { toast } from 'sonner'
import { DateRange } from 'react-day-picker'
import {
  Calendar,
  Edit,
  Trash,
  Trash2,
  Search,
  X,
} from 'lucide-react'
import { type Holiday } from '@/lib/types'

interface HolidaysListProps {
  className?: string
}

export function HolidaysList({ className }: HolidaysListProps) {
  const [open, setOpen] = useState(false)
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [loading, setLoading] = useState(false)
  const [editingHoliday, setEditingHoliday] = useState<Holiday | null>(null)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [selectedHolidays, setSelectedHolidays] = useState<string[]>([])
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [deleteType, setDeleteType] = useState<'single' | 'bulk'>('single')
  const [holidayToDelete, setHolidayToDelete] = useState<string | null>(null)

  // Filter states
  const [searchTerm, setSearchTerm] = useState('')
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined)

  // Form states
  const [formData, setFormData] = useState<Partial<Holiday>>({
    name: '',
    date: '',
  })

  // Fetch holidays
  const fetchHolidays = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/holidays')
      if (!response.ok) throw new Error('Failed to fetch holidays')
      const data = await response.json()
      setHolidays(data)
    } catch (error) {
      console.error('Error fetching holidays:', error)
      toast.error('Failed to load holidays')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      fetchHolidays()
    }
  }, [open])

  // Filter holidays
  const filteredHolidays = holidays.filter(holiday => {
    const matchesSearch = searchTerm === '' ||
      holiday.name.toLowerCase().includes(searchTerm.toLowerCase())

    // Date range filter
    let matchesDateRange = true
    if (dateRange?.from || dateRange?.to) {
      const holidayDate = new Date(holiday.date)
      if (dateRange.from) {
        matchesDateRange = matchesDateRange && holidayDate >= dateRange.from
      }
      if (dateRange.to) {
        matchesDateRange = matchesDateRange && holidayDate <= dateRange.to
      }
    }

    return matchesSearch && matchesDateRange
  })

  // Clear all filters
  const clearFilters = () => {
    setSearchTerm('')
    setDateRange(undefined)
    setSelectedHolidays([])
  }

  const hasActiveFilters = searchTerm !== '' || dateRange !== undefined

  // Toggle individual holiday selection
  const toggleHolidaySelection = (id: string) => {
    setSelectedHolidays(prev =>
      prev.includes(id)
        ? prev.filter(hId => hId !== id)
        : [...prev, id]
    )
  }

  // Select/deselect all holidays
  const selectAllHolidays = () => {
    const allSelected = filteredHolidays.length > 0 &&
      filteredHolidays.every(h => selectedHolidays.includes(h.id!))

    if (allSelected) {
      setSelectedHolidays([])
    } else {
      setSelectedHolidays(filteredHolidays.map(h => h.id!))
    }
  }

  // Handle update holiday
  const handleUpdateHoliday = async () => {
    if (!editingHoliday) return

    if (!formData.date || !formData.name) {
      toast.error('Please fill in required fields')
      return
    }

    try {
      const response = await fetch(`/api/holidays/${editingHoliday.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          date: formData.date,
          year: new Date(formData.date).getFullYear(),
          country_code: 'US',
          holiday_type: 'public',
          is_fixed: true,
          is_global: false,
        }),
      })

      if (!response.ok) throw new Error('Failed to update holiday')

      toast.success('Holiday updated successfully')
      setShowEditDialog(false)
      setEditingHoliday(null)
      setFormData({
        name: '',
        date: '',
      })
      fetchHolidays()
    } catch (error) {
      console.error('Error updating holiday:', error)
      toast.error('Failed to update holiday')
    }
  }

  // Handle delete holiday (single or bulk)
  const handleDeleteHoliday = async () => {
    if (!holidayToDelete && selectedHolidays.length === 0) {
      toast.error('No holiday selected for deletion')
      return
    }

    setLoading(true)
    try {
      if (deleteType === 'single' && holidayToDelete) {
        // Single delete
        const response = await fetch(`/api/holidays/${holidayToDelete}`, {
          method: 'DELETE',
        })

        if (!response.ok) throw new Error('Failed to delete holiday')

        toast.success('Holiday deleted successfully')
        setHolidayToDelete(null)
      } else if (deleteType === 'bulk' && selectedHolidays.length > 0) {
        // Bulk delete
        const deletePromises = selectedHolidays.map(id =>
          fetch(`/api/holidays/${id}`, { method: 'DELETE' })
        )

        await Promise.all(deletePromises)

        toast.success(`${selectedHolidays.length} holidays deleted successfully`)
        setSelectedHolidays([])
      }

      setIsDeleteDialogOpen(false)
      await fetchHolidays()
    } catch (error) {
      console.error('Error deleting holiday(s):', error)
      toast.error('Failed to delete holiday(s)')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button
            variant="outline"
            className={`gap-2 border-black text-black hover:bg-gray-100 ${className}`}
          >
            <Calendar className="h-4 w-4" />
            Holidays List
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Manage Holidays</DialogTitle>
            <DialogDescription>
              View, add, edit, and delete holidays from the database
            </DialogDescription>
          </DialogHeader>

          {/* Toolbar Section */}
          <div className="space-y-4 py-4 border-b">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search holidays..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 w-56"
                  />
                </div>
                <DateRangePicker
                  date={dateRange}
                  onDateChange={setDateRange}
                  placeholder="Filter by date range"
                  presets={[
                    { label: 'This Month', value: dateRangePresets.thisMonth },
                    { label: 'Next Month', value: dateRangePresets.nextMonth },
                    { label: 'This Year', value: dateRangePresets.thisYear },
                    { label: 'Next Year', value: dateRangePresets.nextYear },
                    { label: 'Last 30 Days', value: dateRangePresets.last30Days },
                    { label: 'Next 30 Days', value: dateRangePresets.next30Days },
                  ]}
                />
                {hasActiveFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="h-8 px-2"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Clear filters
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                {selectedHolidays.length > 0 && (
                  <Button
                    onClick={() => {
                      setDeleteType('bulk')
                      setIsDeleteDialogOpen(true)
                    }}
                    variant="destructive"
                    size="sm"
                    className="gap-2"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Selected ({selectedHolidays.length})
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Table Section */}
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <input
                      type="checkbox"
                      checked={
                        filteredHolidays.length > 0 &&
                        filteredHolidays.every(h => selectedHolidays.includes(h.id!))
                      }
                      onChange={selectAllHolidays}
                      className="rounded border-gray-300"
                    />
                  </TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8">
                      Loading holidays...
                    </TableCell>
                  </TableRow>
                ) : filteredHolidays.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8">
                      No holidays found
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredHolidays.map((holiday) => (
                    <TableRow key={holiday.id}>
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={selectedHolidays.includes(holiday.id!)}
                          onChange={() => toggleHolidaySelection(holiday.id!)}
                          className="rounded border-gray-300"
                        />
                      </TableCell>
                      <TableCell className="font-medium">{holiday.name}</TableCell>
                      <TableCell>{format(new Date(holiday.date), 'MMM d, yyyy')}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingHoliday(holiday)
                              setFormData({
                                name: holiday.name,
                                date: holiday.date,
                              })
                              setShowEditDialog(true)
                            }}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setHolidayToDelete(holiday.id!)
                              setDeleteType('single')
                              setIsDeleteDialogOpen(true)
                            }}
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between pt-4 border-t">
            <p className="text-sm text-muted-foreground">
              Showing {filteredHolidays.length} of {holidays.length} holidays
              {dateRange && (dateRange.from || dateRange.to) && (
                <span className="ml-2">
                  ({dateRange.from && format(dateRange.from, 'MMM d, yyyy')}
                  {dateRange.from && dateRange.to && ' - '}
                  {dateRange.to && format(dateRange.to, 'MMM d, yyyy')})
                </span>
              )}
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Holiday Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Holiday</DialogTitle>
            <DialogDescription>
              Update the holiday details
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="edit-name" className="text-right">
                Name
              </Label>
              <Input
                id="edit-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="col-span-3"
                placeholder="Holiday name"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="edit-date" className="text-right">
                Date
              </Label>
              <Input
                id="edit-date"
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="col-span-3"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => {
              setShowEditDialog(false)
              setEditingHoliday(null)
            }}>
              Cancel
            </Button>
            <Button onClick={handleUpdateHoliday}>Update Holiday</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
            <DialogDescription>
              {deleteType === 'single'
                ? 'Are you sure you want to delete this holiday? This action cannot be undone.'
                : `Are you sure you want to delete ${selectedHolidays.length} selected holidays? This action cannot be undone.`
              }
            </DialogDescription>
          </DialogHeader>
          <div className="bg-red-50 border border-red-200 rounded-md p-4 my-4">
            <div className="flex items-start">
              <X className="h-5 w-5 text-red-600 mr-2 mt-0.5" />
              <div className="text-sm text-red-800">
                <p className="font-semibold">Warning:</p>
                <p>This will permanently remove the holiday(s) from the database.</p>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIsDeleteDialogOpen(false)
                setHolidayToDelete(null)
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteHoliday}
              disabled={loading}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {deleteType === 'single' ? 'Delete Holiday' : `Delete ${selectedHolidays.length} Holidays`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}