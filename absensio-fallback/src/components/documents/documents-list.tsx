'use client'

import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import { FileText, Image, FileSpreadsheet, Download, Eye, Calendar, User, Filter, CalendarIcon, ArrowUpDown, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Calendar as CalendarComponent } from '@/components/ui/calendar'
import { Label } from '@/components/ui/label'
import { type LeaveAttachment, type LeaveRequest } from '@/lib/types'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'

interface DocumentRecord {
  id: string
  user_id: string
  file_url: string
  original_filename: string
  file_size: number
  mime_type: string
  leave_type: string
  start_date?: string
  end_date?: string
  created_at: string
  updated_at: string
  metadata: any
  user?: { full_name: string; email: string; role: string }
  leave_request?: {
    id: string
    status: string
    start_date: string
    end_date: string
  }
}

interface DocumentsListProps {
  documents: DocumentRecord[]
  userRole: string
  currentUserId: string
  onDocumentDeleted?: () => void
}

export function DocumentsList({ documents: initialDocuments, userRole, currentUserId, onDocumentDeleted }: DocumentsListProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>(initialDocuments)
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [userFilter, setUserFilter] = useState<string>('all')
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest')
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined)
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined)
  const [selectedDocument, setSelectedDocument] = useState<LeaveAttachment | null>(null)
  const [isDeleting, setIsDeleting] = useState<string | null>(null)

  // Update documents when initialDocuments prop changes
  useEffect(() => {
    setDocuments(initialDocuments)
  }, [initialDocuments])

  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) {
      return <Image className="h-4 w-4" />
    } else if (type === 'application/pdf') {
      return <FileText className="h-4 w-4" />
    } else if (type === 'text/csv') {
      return <FileSpreadsheet className="h-4 w-4" />
    }
    return <FileText className="h-4 w-4" />
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin':
        return 'bg-purple-100 text-purple-800'
      case 'accountant':
        return 'bg-blue-100 text-blue-800'
      case 'team_lead':
      case 'team_leader':
        return 'bg-orange-100 text-orange-800'
      case 'employee':
        return 'bg-gray-100 text-gray-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const formatRole = (role: string) => {
    switch (role) {
      case 'team_lead':
      case 'team_leader':
        return 'Team Lead'
      case 'admin':
        return 'Admin'
      case 'accountant':
        return 'Accountant'
      case 'employee':
        return 'Employee'
      default:
        return role?.charAt(0).toUpperCase() + role?.slice(1) || 'Unknown'
    }
  }

  const getLeaveTypeColor = (type: string) => {
    switch (type) {
      case 'sick':
        return 'bg-red-100 text-red-800'
      case 'maternity':
        return 'bg-pink-100 text-pink-800'
      case 'paternity':
        return 'bg-blue-100 text-blue-800'
      case 'paid':
        return 'bg-green-100 text-green-800'
      case 'unpaid':
        return 'bg-gray-100 text-gray-800'
      case 'emergency':
        return 'bg-orange-100 text-orange-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const downloadFile = async (attachment: LeaveAttachment) => {
    try {
      const response = await fetch(attachment.url)
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = attachment.originalName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Error downloading file:', error)
    }
  }

  const canPreview = (type: string) => {
    return type.startsWith('image/') || type === 'application/pdf'
  }

  const canDeleteDocument = (documentUserId: string) => {
    // Users can delete their own documents, admins can delete any document
    return userRole === 'admin' || documentUserId === currentUserId
  }

  const deleteDocument = async (documentId: string, fileName: string) => {
    if (isDeleting) return

    setIsDeleting(documentId)
    const supabase = createClient()

    try {
      // First delete the database record
      const { error: dbError } = await supabase
        .from('leave_documents')
        .delete()
        .eq('id', documentId)

      if (dbError) {
        console.error('Database deletion error:', dbError)
        toast.error('Failed to delete document record')
        return
      }

      // Then delete the file from storage
      const { error: storageError } = await supabase.storage
        .from('leave-documents')
        .remove([fileName])

      if (storageError) {
        console.error('Storage deletion error:', storageError)
        // Don't fail the whole operation if storage deletion fails
        // The database record is already deleted
      }

      toast.success('Document deleted successfully')

      // Remove the document from local state immediately
      setDocuments(prev => prev.filter(doc => doc.id !== documentId))

      // Call parent callback if provided
      onDocumentDeleted?.()
    } catch (error) {
      console.error('Delete error:', error)
      toast.error('Failed to delete document')
    } finally {
      setIsDeleting(null)
    }
  }

  // Get unique users for filter dropdown
  const uniqueUsers = Array.from(
    new Map(documents.map(doc => [doc.user?.full_name, doc.user])).values()
  ).filter(user => user?.full_name)

  // Filter documents based on search and filters
  const filteredDocuments = documents.filter(doc => {
    const matchesSearch = searchQuery === '' ||
      doc.user?.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.leave_type.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.original_filename.toLowerCase().includes(searchQuery.toLowerCase())

    const matchesType = typeFilter === 'all' || doc.leave_type === typeFilter
    const matchesUser = userFilter === 'all' || doc.user?.full_name === userFilter

    // Date range filtering
    const docDate = new Date(doc.created_at)
    const matchesDateFrom = !dateFrom || docDate >= dateFrom
    const matchesDateTo = !dateTo || docDate <= dateTo

    return matchesSearch && matchesType && matchesUser && matchesDateFrom && matchesDateTo
  })

  // Convert documents to display format and apply sorting
  const displayDocuments = filteredDocuments
    .map(doc => ({
      id: doc.id,
      originalName: doc.original_filename,
      fileName: doc.metadata?.storage_path || doc.original_filename,
      url: doc.file_url,
      size: doc.file_size,
      type: doc.mime_type,
      uploadedAt: doc.created_at,
      requestId: doc.leave_request?.id || '',
      requestType: doc.leave_type,
      requestStatus: doc.leave_request?.status || 'pending',
      requestStartDate: doc.start_date || doc.leave_request?.start_date,
      requestEndDate: doc.end_date || doc.leave_request?.end_date,
      requestCreatedAt: doc.created_at,
      userName: doc.user?.full_name || 'Unknown User',
      userEmail: doc.user?.email || '',
      userRole: doc.user?.role || 'employee',
      userId: doc.user_id
    }))
    .sort((a, b) => {
      const dateA = new Date(a.uploadedAt).getTime()
      const dateB = new Date(b.uploadedAt).getTime()
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB
    })

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="space-y-4">
        {/* Search Bar */}
        <div className="w-full">
          <Input
            placeholder="Search documents, users, or file names..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full"
          />
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Type Filter */}
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="sick">Sick Leave</SelectItem>
              <SelectItem value="maternity">Maternity</SelectItem>
              <SelectItem value="paternity">Paternity</SelectItem>
              <SelectItem value="emergency">Emergency</SelectItem>
            </SelectContent>
          </Select>

          {/* User Filter (only show for admin/accountant) */}
          {(userRole === 'admin' || userRole === 'accountant') && (
            <Select value={userFilter} onValueChange={setUserFilter}>
              <SelectTrigger>
                <SelectValue placeholder="User" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Users</SelectItem>
                {uniqueUsers.map((user) => (
                  <SelectItem key={user?.full_name} value={user?.full_name || ''}>
                    {user?.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {/* Sort Order */}
          <Select value={sortOrder} onValueChange={(value: 'newest' | 'oldest') => setSortOrder(value)}>
            <SelectTrigger>
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest First</SelectItem>
              <SelectItem value="oldest">Oldest First</SelectItem>
            </SelectContent>
          </Select>

          {/* Date From */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  'justify-start text-left font-normal',
                  !dateFrom && 'text-muted-foreground'
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateFrom ? format(dateFrom, 'MMM d, yyyy') : 'From date'}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <CalendarComponent
                mode="single"
                selected={dateFrom}
                onSelect={setDateFrom}
                initialFocus
              />
              {dateFrom && (
                <div className="p-3 border-t">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDateFrom(undefined)}
                    className="w-full"
                  >
                    Clear
                  </Button>
                </div>
              )}
            </PopoverContent>
          </Popover>

          {/* Date To */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  'justify-start text-left font-normal',
                  !dateTo && 'text-muted-foreground'
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateTo ? format(dateTo, 'MMM d, yyyy') : 'To date'}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <CalendarComponent
                mode="single"
                selected={dateTo}
                onSelect={setDateTo}
                initialFocus
              />
              {dateTo && (
                <div className="p-3 border-t">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDateTo(undefined)}
                    className="w-full"
                  >
                    Clear
                  </Button>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>

        {/* Active Filters Summary */}
        {(typeFilter !== 'all' || userFilter !== 'all' || dateFrom || dateTo || searchQuery) && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Active filters:</span>
            {typeFilter !== 'all' && (
              <Badge variant="secondary" className="cursor-pointer" onClick={() => setTypeFilter('all')}>
                Type: {typeFilter} ×
              </Badge>
            )}
            {userFilter !== 'all' && (
              <Badge variant="secondary" className="cursor-pointer" onClick={() => setUserFilter('all')}>
                User: {userFilter} ×
              </Badge>
            )}
            {dateFrom && (
              <Badge variant="secondary" className="cursor-pointer" onClick={() => setDateFrom(undefined)}>
                From: {format(dateFrom, 'MMM d')} ×
              </Badge>
            )}
            {dateTo && (
              <Badge variant="secondary" className="cursor-pointer" onClick={() => setDateTo(undefined)}>
                To: {format(dateTo, 'MMM d')} ×
              </Badge>
            )}
            {searchQuery && (
              <Badge variant="secondary" className="cursor-pointer" onClick={() => setSearchQuery('')}>
                Search: "{searchQuery}" ×
              </Badge>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setTypeFilter('all')
                setUserFilter('all')
                setDateFrom(undefined)
                setDateTo(undefined)
                setSearchQuery('')
                setSortOrder('newest')
              }}
              className="h-6 px-2 text-xs"
            >
              Clear all
            </Button>
          </div>
        )}
      </div>

      {/* Documents Grid */}
      {displayDocuments.length === 0 ? (
        <div className="text-center py-8">
          <Filter className="mx-auto h-8 w-8 text-gray-400 mb-2" />
          <p className="text-muted-foreground">No documents match your current filters</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayDocuments.map((attachment, index) => (
            <Card key={`${attachment.requestId}-${index}`} className="hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="space-y-3">
                  {/* File Info */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-2 flex-1 min-w-0">
                      {getFileIcon(attachment.type)}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate" title={attachment.originalName}>
                          {attachment.originalName}
                        </p>
                        <p className="text-xs text-gray-500">
                          {formatFileSize(attachment.size)}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {attachment.type.split('/')[1]?.toUpperCase()}
                    </Badge>
                  </div>

                  {/* Leave Request Info */}
                  <div className="space-y-2 pt-2 border-t">
                    <div className="flex items-center">
                      <Badge className={getLeaveTypeColor(attachment.requestType)}>
                        {attachment.requestType.charAt(0).toUpperCase() + attachment.requestType.slice(1)} Leave
                      </Badge>
                    </div>

                    {userRole !== 'employee' && (
                      <div className="flex items-center space-x-1 text-xs text-gray-600">
                        <User className="h-3 w-3" />
                        <span>{attachment.userName}</span>
                      </div>
                    )}

                    <div className="flex items-center space-x-1 text-sm font-medium text-gray-700">
                      <Calendar className="h-4 w-4 text-blue-600" />
                      <span>
                        {attachment.requestStartDate && attachment.requestEndDate ? (
                          attachment.requestStartDate === attachment.requestEndDate ? (
                            // Single day leave
                            format(new Date(attachment.requestStartDate), 'MMM d, yyyy')
                          ) : (
                            // Multi-day leave
                            <>
                              {format(new Date(attachment.requestStartDate), 'MMM d')} - {format(new Date(attachment.requestEndDate), 'MMM d, yyyy')}
                            </>
                          )
                        ) : (
                          <span className="text-orange-600">Leave dates not specified</span>
                        )}
                      </span>
                    </div>

                    <p className="text-xs text-gray-500">
                      Uploaded: {format(new Date(attachment.uploadedAt), 'MMM d, yyyy')}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex justify-end space-x-2 pt-2">
                    {canPreview(attachment.type) && (
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedDocument(attachment)}
                          >
                            <Eye className="h-4 w-4 mr-1" />
                            View
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-4xl max-h-[90vh]">
                          <DialogHeader>
                            <DialogTitle className="flex items-center space-x-2">
                              {getFileIcon(attachment.type)}
                              <span>{attachment.originalName}</span>
                            </DialogTitle>
                          </DialogHeader>
                          <ScrollArea className="h-[calc(90vh-120px)]">
                            {attachment.type.startsWith('image/') ? (
                              <img
                                src={attachment.url}
                                alt={attachment.originalName}
                                className="w-full h-auto"
                              />
                            ) : attachment.type === 'application/pdf' ? (
                              <iframe
                                src={attachment.url}
                                className="w-full h-[calc(90vh-120px)]"
                                title={attachment.originalName}
                              />
                            ) : null}
                          </ScrollArea>
                        </DialogContent>
                      </Dialog>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => downloadFile(attachment)}
                    >
                      <Download className="h-4 w-4 mr-1" />
                      Download
                    </Button>

                    {/* Delete Button with Confirmation */}
                    {canDeleteDocument(attachment.userId) && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            disabled={isDeleting === attachment.id}
                          >
                            <Trash2 className="h-4 w-4 mr-1" />
                            {isDeleting === attachment.id ? 'Deleting...' : 'Delete'}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Document</AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to delete "{attachment.originalName}"? This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deleteDocument(attachment.id, attachment.fileName)}
                              className="bg-red-600 hover:bg-red-700"
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}