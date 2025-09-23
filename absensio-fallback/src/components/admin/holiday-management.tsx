'use client'

import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Calendar, Plus, Trash2, Download, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { Holiday } from '@/lib/types'
import { HolidayForm } from '@/components/forms/holiday-form'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'

export function HolidayManagement() {
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [showAddForm, setShowAddForm] = useState(false)
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const [isImporting, setIsImporting] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    fetchHolidays()
  }, [selectedYear])

  const fetchHolidays = async () => {
    try {
      const response = await fetch(`/api/holidays?year=${selectedYear}&country=BG`)
      if (!response.ok) throw new Error('Failed to fetch holidays')

      const data = await response.json()
      setHolidays(data.holidays || [])
    } catch (error) {
      console.error('Error fetching holidays:', error)
      toast.error('Failed to load holidays')
    } finally {
      setIsLoading(false)
    }
  }

  const handleImportFromAPI = async () => {
    setIsImporting(true)
    try {
      const response = await fetch('/api/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: selectedYear,
          countryCode: 'BG',
          fetchFromAPI: true
        })
      })

      if (!response.ok) throw new Error('Failed to import holidays')

      const data = await response.json()
      toast.success(`Imported ${data.imported} holidays, skipped ${data.skipped} existing`)
      fetchHolidays()
    } catch (error) {
      console.error('Error importing holidays:', error)
      toast.error('Failed to import holidays from API')
    } finally {
      setIsImporting(false)
    }
  }

  const handleDeleteHoliday = async (holidayId: string) => {
    try {
      const response = await fetch(`/api/holidays?id=${holidayId}`, {
        method: 'DELETE'
      })

      if (!response.ok) throw new Error('Failed to delete holiday')

      toast.success('Holiday deleted successfully')
      fetchHolidays()
    } catch (error) {
      console.error('Error deleting holiday:', error)
      toast.error('Failed to delete holiday')
    }
  }

  const handleDeleteAllHolidays = async () => {
    try {
      const response = await fetch(`/api/holidays?year=${selectedYear}&country=BG`, {
        method: 'DELETE'
      })

      if (!response.ok) throw new Error('Failed to delete holidays')

      toast.success('All holidays deleted successfully')
      fetchHolidays()
    } catch (error) {
      console.error('Error deleting holidays:', error)
      toast.error('Failed to delete holidays')
    }
  }

  const handleAddHolidays = async (newHolidays: Partial<Holiday>[]) => {
    try {
      const response = await fetch('/api/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: selectedYear,
          countryCode: 'BG',
          fetchFromAPI: false,
          holidays: newHolidays
        })
      })

      if (!response.ok) throw new Error('Failed to add holidays')

      const data = await response.json()
      toast.success(`Added ${data.imported} holidays successfully`)
      setShowAddForm(false)
      fetchHolidays()
    } catch (error) {
      console.error('Error adding holidays:', error)
      toast.error('Failed to add holidays')
    }
  }

  const groupedHolidays = holidays.reduce((acc, holiday) => {
    const month = format(new Date(holiday.date), 'MMMM')
    if (!acc[month]) acc[month] = []
    acc[month].push(holiday)
    return acc
  }, {} as Record<string, Holiday[]>)

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Public Holidays</CardTitle>
              <CardDescription>
                Manage public holidays for Bulgaria that affect leave calculations
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="px-3 py-2 border rounded-md"
              >
                {[...Array(5)].map((_, i) => {
                  const year = new Date().getFullYear() - 2 + i
                  return (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  )
                })}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="list" className="space-y-4">
            <TabsList>
              <TabsTrigger value="list">Holiday List</TabsTrigger>
              <TabsTrigger value="add">Add Local Holidays</TabsTrigger>
              <TabsTrigger value="import">Import Options</TabsTrigger>
            </TabsList>

            <TabsContent value="list" className="space-y-4">
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">
                  Loading holidays...
                </div>
              ) : holidays.length === 0 ? (
                <div className="text-center py-8">
                  <Calendar className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">
                    No holidays found for {selectedYear}
                  </p>
                  <Button
                    className="mt-4"
                    onClick={() => setShowAddForm(true)}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add Holidays
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <p className="text-sm text-muted-foreground">
                      Total holidays: {holidays.length}
                    </p>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="destructive" size="sm">
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete All
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete All Holidays?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will delete all holidays for {selectedYear}. This action cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={handleDeleteAllHolidays}>
                            Delete All
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>

                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Holiday Name</TableHead>
                          <TableHead>Local Name</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {holidays.map((holiday) => (
                          <TableRow key={holiday.id}>
                            <TableCell className="font-medium">
                              {format(new Date(holiday.date), 'dd MMMM yyyy')}
                            </TableCell>
                            <TableCell>{holiday.name}</TableCell>
                            <TableCell>{holiday.local_name || '-'}</TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {holiday.is_global ? 'National' : 'Regional'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteHoliday(holiday.id!)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </TabsContent>

            <TabsContent value="add" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Add Local Holidays</CardTitle>
                  <CardDescription>
                    Manually add Bulgarian public holidays for {selectedYear}. You can add multiple holidays at once.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <HolidayForm
                    year={selectedYear}
                    onSubmit={handleAddHolidays}
                    onCancel={() => setShowAddForm(false)}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="import" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Import Options</CardTitle>
                  <CardDescription>
                    Import holidays from external sources
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between p-4 border rounded-lg">
                    <div>
                      <h3 className="font-medium">Import from Nager.Date API</h3>
                      <p className="text-sm text-muted-foreground">
                        Automatically import Bulgarian public holidays for {selectedYear}
                      </p>
                    </div>
                    <Button
                      onClick={handleImportFromAPI}
                      disabled={isImporting}
                    >
                      {isImporting ? (
                        <>Importing...</>
                      ) : (
                        <>
                          <Download className="mr-2 h-4 w-4" />
                          Import
                        </>
                      )}
                    </Button>
                  </div>

                  <div className="flex items-center justify-between p-4 border rounded-lg opacity-50">
                    <div>
                      <h3 className="font-medium">Import from CSV</h3>
                      <p className="text-sm text-muted-foreground">
                        Upload a CSV file with holiday data (Coming soon)
                      </p>
                    </div>
                    <Button disabled>
                      <Upload className="mr-2 h-4 w-4" />
                      Upload
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}