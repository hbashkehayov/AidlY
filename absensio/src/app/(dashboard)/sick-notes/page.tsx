'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { format, parseISO } from 'date-fns'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/client'
import { useAppCache } from '@/lib/contexts/app-cache-context'
import { calculateWorkingDays } from '@/lib/utils/working-days'
import { refreshNotifications } from '@/lib/utils/notifications'
import { 
  Upload, 
  FileText, 
  Calendar, 
  User, 
  AlertCircle, 
  CheckCircle, 
  Filter,
  X,
  Download,
  Eye
} from 'lucide-react'

interface SickNote {
  id: string
  user_id: string
  file_url: string
  start_date: string
  end_date: string
  created_at: string
  profiles?: {
    full_name: string
    email: string
    team_id: string
  }
}

interface User {
  id: string
  full_name: string
  email: string
  role: string
}

interface FilterState {
  startDate: string
  endDate: string
  userId: string
}

export default function SickNotesPage() {
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [archiving, setArchiving] = useState<string | null>(null)
  const [sickNotes, setSickNotes] = useState<SickNote[]>([])
  const [filteredNotes, setFilteredNotes] = useState<SickNote[]>([])
  const [teamMembers, setTeamMembers] = useState<User[]>([])
  const [allUsers, setAllUsers] = useState<User[]>([])
  const [showUploadForm, setShowUploadForm] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  
  // Upload form state
  const [uploadStartDate, setUploadStartDate] = useState('')
  const [uploadEndDate, setUploadEndDate] = useState('')
  const [selectedUserId, setSelectedUserId] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  
  // Filters state
  const [filters, setFilters] = useState<FilterState>({
    startDate: '',
    endDate: '',
    userId: ''
  })
  
  const fileInputRef = useRef<HTMLInputElement>(null)
  const supabase = createClient()
  const { getCurrentUser } = useAppCache()
  const user = getCurrentUser()

  const fetchData = async () => {
    setLoading(true)
    try {
      // Fetch sick notes through API with proper filtering
      const url = `/api/sick-notes?include_user=true`
      console.log('Frontend fetch:', url)
      const response = await fetch(url)
      const result = await response.json()
      
      if (response.ok && result.data) {
        console.log('Received sick notes:', result.data.length)
        setSickNotes(result.data)
      } else {
        console.error('Failed to fetch sick notes:', result.error)
        setError(result.error || 'Failed to load sick notes')
      }

      // Fetch team members or all users based on role
      if (user?.role === 'admin' || user?.role === 'accountant') {
        const { data: users } = await supabase
          .from('profiles')
          .select('id, full_name, email, role')
          .order('full_name')
        
        if (users) {
          setAllUsers(users)
        }
      } else if (user?.role === 'team_leader' && user?.team_id) {
        const { data: members } = await supabase
          .from('profiles')
          .select('id, full_name, email, role')
          .eq('team_id', user.team_id)
          .order('full_name')
        
        if (members) {
          setTeamMembers(members)
        }
      }
    } catch (error) {
      console.error('Error fetching sick notes:', error)
      setError('Failed to load sick notes')
    } finally {
      setLoading(false)
    }
  }

  const applyFilters = () => {
    let filtered = [...sickNotes]

    if (filters.startDate) {
      filtered = filtered.filter(note => note.start_date >= filters.startDate)
    }

    if (filters.endDate) {
      filtered = filtered.filter(note => note.end_date <= filters.endDate)
    }

    if (filters.userId) {
      filtered = filtered.filter(note => note.user_id === filters.userId)
    }

    setFilteredNotes(filtered)
  }

  useEffect(() => {
    if (user) {
      // Record visit time for notification tracking
      localStorage.setItem('lastSickNotesVisit', new Date().toISOString())
      
      // Refresh notifications to clear the badge
      refreshNotifications()
      
      fetchData()
    }
  }, [user])

  useEffect(() => {
    applyFilters()
  }, [sickNotes, filters])

  const clearFilters = () => {
    setFilters({ startDate: '', endDate: '', userId: '' })
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']
      if (!allowedTypes.includes(file.type)) {
        setError('Invalid file type. Only JPG, PNG, and PDF files are allowed.')
        return
      }

      // Validate file size (max 10MB)
      const maxSize = 10 * 1024 * 1024
      if (file.size > maxSize) {
        setError('File size too large. Maximum 10MB allowed.')
        return
      }

      setSelectedFile(file)
      setError('')
    }
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFile || !uploadStartDate || !uploadEndDate) {
      setError('Please fill all required fields')
      return
    }

    if (new Date(uploadStartDate) > new Date(uploadEndDate)) {
      setError('End date must be after or equal to start date')
      return
    }

    setUploading(true)
    setError('')
    setSuccess('')

    try {
      const formData = new FormData()
      formData.append('file', selectedFile)
      formData.append('start_date', uploadStartDate)
      formData.append('end_date', uploadEndDate)
      if (selectedUserId && user?.role !== 'employee') {
        formData.append('user_id', selectedUserId)
      }

      const response = await fetch('/api/sick-notes/upload', {
        method: 'POST',
        body: formData
      })

      const result = await response.json()

      if (!response.ok) {
        setError(result.error || 'Upload failed')
      } else {
        setSuccess('Sick note uploaded successfully!')
        // Reset form
        setUploadStartDate('')
        setUploadEndDate('')
        setSelectedUserId('')
        setSelectedFile(null)
        setShowUploadForm(false)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
        // Refresh data
        fetchData()
      }
    } catch (error) {
      console.error('Upload error:', error)
      setError('An unexpected error occurred during upload')
    } finally {
      setUploading(false)
    }
  }

  const handleViewFile = (sickNoteId: string) => {
    window.open(`/api/sick-notes/${sickNoteId}/view`, '_blank', 'noopener,noreferrer')
  }


  const canUploadForOthers = () => {
    return user?.role === 'admin' || user?.role === 'team_leader'
  }


  const getUserDisplayName = (note: SickNote) => {
    return note.profiles?.full_name || note.profiles?.email || 'Unknown User'
  }

  const getWorkingDaysBadge = (startDate: string, endDate: string) => {
    const days = calculateWorkingDays(parseISO(startDate), parseISO(endDate))
    return (
      <Badge variant="outline" className="text-xs">
        {days} working {days === 1 ? 'day' : 'days'}
      </Badge>
    )
  }

  const getMinDate = () => {
    const today = new Date()
    today.setMonth(today.getMonth() - 12) // Allow up to 12 months back
    return today.toISOString().split('T')[0]
  }

  const getMaxDate = () => {
    const today = new Date()
    return today.toISOString().split('T')[0]
  }

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-6"></div>
          <div className="grid gap-6">
            <div className="h-40 bg-gray-200 rounded"></div>
            <div className="h-64 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Sick Notes</h1>
          <p className="text-gray-600 mt-2">
            {user?.role === 'employee' 
              ? 'Upload and manage your sick notes'
              : 'Manage sick notes for your team'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center gap-2"
          >
            <Filter className="w-4 h-4" />
            Filters
          </Button>
          <Button
            onClick={() => setShowUploadForm(true)}
            className="flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            Upload Sick Note
          </Button>
        </div>
      </div>

      {/* Success Message */}
      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg flex items-start">
          <CheckCircle className="w-5 h-5 mt-0.5 mr-2 flex-shrink-0" />
          <span className="text-sm">{success}</span>
        </div>
      )}

      {/* Filters */}
      {showFilters && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Filters</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="filter-start-date">Start Date</Label>
                <Input
                  id="filter-start-date"
                  type="date"
                  value={filters.startDate}
                  onChange={(e) => setFilters({...filters, startDate: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="filter-end-date">End Date</Label>
                <Input
                  id="filter-end-date"
                  type="date"
                  value={filters.endDate}
                  onChange={(e) => setFilters({...filters, endDate: e.target.value})}
                />
              </div>
              {(user?.role === 'admin' || user?.role === 'accountant' || user?.role === 'team_leader') && (
                <div className="space-y-2">
                  <Label htmlFor="filter-user">Employee</Label>
                  <select
                    id="filter-user"
                    className="flex h-11 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    value={filters.userId}
                    onChange={(e) => setFilters({...filters, userId: e.target.value})}
                  >
                    <option value="">All employees</option>
                    {(user?.role === 'admin' || user?.role === 'accountant' ? allUsers : teamMembers).map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.full_name || member.email}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex items-end">
                <Button variant="outline" onClick={clearFilters} className="w-full">
                  <X className="w-4 h-4 mr-2" />
                  Clear
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Upload Form Modal */}
      {showUploadForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle className="text-lg">Upload Sick Note</CardTitle>
              <CardDescription>Upload a new sick note document</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleUpload} className="space-y-4">
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-start">
                    <AlertCircle className="w-5 h-5 mt-0.5 mr-2 flex-shrink-0" />
                    <span className="text-sm">{error}</span>
                  </div>
                )}
                
                {success && (
                  <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg flex items-start">
                    <CheckCircle className="w-5 h-5 mt-0.5 mr-2 flex-shrink-0" />
                    <span className="text-sm">{success}</span>
                  </div>
                )}

                {canUploadForOthers() && (
                  <div className="space-y-2">
                    <Label htmlFor="user-select">Employee</Label>
                    <select
                      id="user-select"
                      className="flex h-11 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      value={selectedUserId}
                      onChange={(e) => setSelectedUserId(e.target.value)}
                    >
                      <option value="">Select employee (optional - defaults to you)</option>
                      {(user?.role === 'admin' ? allUsers : teamMembers).map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.full_name || member.email}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="upload-start-date">Start Date</Label>
                    <Input
                      id="upload-start-date"
                      type="date"
                      value={uploadStartDate}
                      onChange={(e) => setUploadStartDate(e.target.value)}
                      min={getMinDate()}
                      max={getMaxDate()}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="upload-end-date">End Date</Label>
                    <Input
                      id="upload-end-date"
                      type="date"
                      value={uploadEndDate}
                      onChange={(e) => setUploadEndDate(e.target.value)}
                      min={uploadStartDate || getMinDate()}
                      max={getMaxDate()}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="file-input">File (PDF, JPG, PNG - max 10MB)</Label>
                  <Input
                    id="file-input"
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleFileSelect}
                    required
                  />
                  {selectedFile && (
                    <p className="text-sm text-gray-600">
                      Selected: {selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </p>
                  )}
                </div>

                <div className="flex justify-end space-x-3 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowUploadForm(false)
                      setError('')
                      setSuccess('')
                    }}
                    disabled={uploading}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={uploading}>
                    {uploading ? 'Uploading...' : 'Upload'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}


      {/* Sick Notes List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Sick Notes ({filteredNotes.length})
          </CardTitle>
          <CardDescription>
            {user?.role === 'employee' 
              ? 'Your uploaded sick notes'
              : 'Sick notes from team members'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredNotes.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500">
                {sickNotes.length === 0 
                  ? 'No sick notes found'
                  : 'No sick notes match the current filters'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredNotes.map((note) => (
                <div key={note.id} className="border rounded-lg p-4 hover:bg-gray-50 transition-colors">
                  <div className="flex justify-between items-start">
                    <div className="space-y-3 flex-1">
                      <div className="flex items-center gap-4 flex-wrap">
                        {user?.role !== 'employee' && (
                          <div className="flex items-center gap-2">
                            <User className="w-4 h-4 text-gray-500" />
                            <span className="font-medium">{getUserDisplayName(note)}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-gray-500" />
                          <span className="text-sm">
                            {format(parseISO(note.start_date), 'MMM dd, yyyy')} - {format(parseISO(note.end_date), 'MMM dd, yyyy')}
                          </span>
                        </div>
                        {getWorkingDaysBadge(note.start_date, note.end_date)}
                      </div>
                      <div className="text-xs text-gray-500">
                        Uploaded on {format(parseISO(note.created_at), 'MMM dd, yyyy HH:mm')}
                      </div>
                    </div>
                    <div className="flex gap-2 ml-4">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleViewFile(note.id)}
                        className="flex items-center gap-2"
                      >
                        <Eye className="w-4 h-4" />
                        View
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const link = document.createElement('a')
                          link.href = `/api/sick-notes/${note.id}/download`
                          link.download = `sick-note-${note.start_date}-${note.end_date}`
                          link.click()
                        }}
                        className="flex items-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        Download
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}