'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { format } from 'date-fns'
import {
  FileText, Image, FileSpreadsheet, Download, Eye,
  User, ChevronRight, Users,
  Trash2, FileIcon, Package, ArrowUpDown
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger
} from '@/components/ui/alert-dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue
} from '@/components/ui/select'
import {
  Table, TableBody, TableCell, TableHead,
  TableHeader, TableRow
} from '@/components/ui/table'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, DropdownMenuSeparator
} from '@/components/ui/dropdown-menu'

interface DocumentRecord {
  id: string
  user_id: string
  file_url: string
  original_filename: string
  file_size: number
  mime_type: string
  leave_type: string
  leave_request_id?: string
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
    type: string
    working_days: number
  }
}

interface DocumentsTableProps {
  documents: DocumentRecord[]
  userRole: string
  currentUserId: string
  onDocumentDeleted?: () => void
}

interface GroupedDocuments {
  userId: string
  userName: string
  userEmail: string
  userRole: string
  requests: {
    requestId: string
    requestType: string
    requestStatus: string
    requestStartDate: string
    requestEndDate: string
    documents: DocumentRecord[]
  }[]
}

export function DocumentsTable({
  documents: initialDocuments,
  userRole,
  currentUserId,
  onDocumentDeleted
}: DocumentsTableProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>(initialDocuments)
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [userFilter, setUserFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [expandedUsers, setExpandedUsers] = useState<Set<string>>(new Set())
  const [expandedRequests, setExpandedRequests] = useState<Set<string>>(new Set())
  const [isDeleting, setIsDeleting] = useState<string | null>(null)
  const [sortBy, setSortBy] = useState<'date' | 'user' | 'type'>('date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  useEffect(() => {
    setDocuments(initialDocuments)
  }, [initialDocuments])

  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) return <Image className="h-4 w-4" />
    if (type === 'application/pdf') return <FileText className="h-4 w-4" />
    if (type === 'text/csv') return <FileSpreadsheet className="h-4 w-4" />
    return <FileIcon className="h-4 w-4" />
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return 'bg-green-100 text-green-800'
      case 'rejected': return 'bg-red-100 text-red-800'
      case 'pending': return 'bg-yellow-100 text-yellow-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getLeaveTypeColor = (type: string) => {
    switch (type) {
      case 'sick': return 'bg-red-100 text-red-800'
      case 'maternity': return 'bg-pink-100 text-pink-800'
      case 'paternity': return 'bg-blue-100 text-blue-800'
      case 'paid': return 'bg-green-100 text-green-800'
      case 'unpaid': return 'bg-gray-100 text-gray-800'
      case 'emergency': return 'bg-orange-100 text-orange-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const downloadFile = async (url: string, filename: string) => {
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      const downloadUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = downloadUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(downloadUrl)
    } catch (error) {
      console.error('Error downloading file:', error)
      toast.error('Failed to download file')
    }
  }

  const deleteDocument = async (documentId: string, fileName: string) => {
    if (isDeleting) return

    setIsDeleting(documentId)
    const supabase = createClient()

    try {
      const { error: dbError } = await supabase
        .from('leave_documents')
        .delete()
        .eq('id', documentId)

      if (dbError) {
        console.error('Database deletion error:', dbError)
        toast.error('Failed to delete document')
        return
      }

      const { error: storageError } = await supabase.storage
        .from('leave-documents')
        .remove([fileName])

      if (storageError) {
        console.error('Storage deletion error:', storageError)
      }

      toast.success('Document deleted successfully')
      setDocuments(prev => prev.filter(doc => doc.id !== documentId))
      onDocumentDeleted?.()
    } catch (error) {
      console.error('Delete error:', error)
      toast.error('Failed to delete document')
    } finally {
      setIsDeleting(null)
    }
  }

  const canDeleteDocument = (documentUserId: string) => {
    return userRole === 'admin' || documentUserId === currentUserId
  }

  const toggleUserExpansion = (userId: string) => {
    setExpandedUsers(prev => {
      const newSet = new Set(prev)
      if (newSet.has(userId)) {
        newSet.delete(userId)
        // Collapse all requests for this user
        const userRequests = groupedData.find(g => g.userId === userId)?.requests || []
        userRequests.forEach(req => {
          expandedRequests.delete(`${userId}-${req.requestId}`)
        })
        setExpandedRequests(new Set(expandedRequests))
      } else {
        newSet.add(userId)
        // Small delay to ensure smooth animation
        setTimeout(() => {
          // Force re-render for animation
        }, 10)
      }
      return newSet
    })
  }

  const toggleRequestExpansion = (userId: string, requestId: string) => {
    setExpandedRequests(prev => {
      const newSet = new Set(prev)
      const key = `${userId}-${requestId}`
      if (newSet.has(key)) {
        newSet.delete(key)
      } else {
        newSet.add(key)
      }
      return newSet
    })
  }

  // Get unique users and statuses for filters
  const uniqueUsers = Array.from(
    new Map(documents.map(doc => [doc.user?.full_name, doc.user])).values()
  ).filter(user => user?.full_name)

  const uniqueStatuses = Array.from(
    new Set(documents.map(doc => doc.leave_request?.status).filter((status): status is string => Boolean(status)))
  )

  // Filter documents
  const filteredDocuments = documents.filter(doc => {
    const matchesSearch = searchQuery === '' ||
      doc.user?.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.original_filename.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.leave_type.toLowerCase().includes(searchQuery.toLowerCase())

    const matchesType = typeFilter === 'all' || doc.leave_type === typeFilter
    const matchesUser = userFilter === 'all' || doc.user?.full_name === userFilter
    const matchesStatus = statusFilter === 'all' || doc.leave_request?.status === statusFilter

    return matchesSearch && matchesType && matchesUser && matchesStatus
  })

  // Group documents by user and then by leave request
  const groupedData = useMemo(() => {
    const grouped: Map<string, GroupedDocuments> = new Map()

    filteredDocuments.forEach(doc => {
      const userId = doc.user_id
      const requestId = doc.leave_request_id || doc.leave_request?.id || `standalone-${doc.id}`

      if (!grouped.has(userId)) {
        grouped.set(userId, {
          userId,
          userName: doc.user?.full_name || 'Unknown User',
          userEmail: doc.user?.email || '',
          userRole: doc.user?.role || 'employee',
          requests: []
        })
      }

      const userGroup = grouped.get(userId)!
      let requestGroup = userGroup.requests.find(r => r.requestId === requestId)

      if (!requestGroup) {
        // Prioritize leave_request data over document fields for dates and status
        const requestStartDate = doc.leave_request?.start_date || doc.start_date || ''
        const requestEndDate = doc.leave_request?.end_date || doc.end_date || ''
        const requestStatus = doc.leave_request?.status || 'unknown'
        const requestType = doc.leave_request?.type || doc.leave_type

        requestGroup = {
          requestId,
          requestType: requestType,
          requestStatus: requestStatus,
          requestStartDate: requestStartDate,
          requestEndDate: requestEndDate,
          documents: []
        }
        userGroup.requests.push(requestGroup)
      }

      requestGroup.documents.push(doc)
    })

    // Sort requests within each user group
    grouped.forEach(userGroup => {
      userGroup.requests.sort((a, b) => {
        const dateA = new Date(a.requestStartDate || 0).getTime()
        const dateB = new Date(b.requestStartDate || 0).getTime()
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB
      })
    })

    // Convert to array and sort
    const result = Array.from(grouped.values())

    result.sort((a, b) => {
      if (sortBy === 'user') {
        return sortOrder === 'asc'
          ? a.userName.localeCompare(b.userName)
          : b.userName.localeCompare(a.userName)
      } else if (sortBy === 'type') {
        const typeA = a.requests[0]?.requestType || ''
        const typeB = b.requests[0]?.requestType || ''
        return sortOrder === 'asc'
          ? typeA.localeCompare(typeB)
          : typeB.localeCompare(typeA)
      } else {
        const dateA = new Date(a.requests[0]?.requestStartDate || 0).getTime()
        const dateB = new Date(b.requests[0]?.requestStartDate || 0).getTime()
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB
      }
    })

    return result
  }, [filteredDocuments, sortBy, sortOrder])

  const totalDocuments = groupedData.reduce(
    (sum, user) => sum + user.requests.reduce(
      (reqSum, req) => reqSum + req.documents.length, 0
    ), 0
  )

  // Add CSS keyframes to the document head
  useEffect(() => {
    const styleId = 'documents-animations'
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style')
      style.id = styleId
      style.textContent = `
        @keyframes slideInFromTop {
          0% {
            opacity: 0;
            transform: translateY(-20px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes slideInFromLeft {
          0% {
            opacity: 0;
            transform: translateX(-30px);
          }
          100% {
            opacity: 1;
            transform: translateX(0);
          }
        }
      `
      document.head.appendChild(style)
    }
  }, [])

  return (
    <div className="space-y-6">
        {/* Filters */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <Input
            placeholder="Search documents, users, or file names..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1"
          />

          <div className="flex gap-2">
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="sick">Sick Leave</SelectItem>
                <SelectItem value="paid">Paid Leave</SelectItem>
                <SelectItem value="unpaid">Unpaid Leave</SelectItem>
                <SelectItem value="maternity">Maternity</SelectItem>
                <SelectItem value="paternity">Paternity</SelectItem>
                <SelectItem value="emergency">Emergency</SelectItem>
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                {uniqueStatuses.map(status => (
                  <SelectItem key={status} value={status}>
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {(userRole === 'admin' || userRole === 'accountant') && (
              <Select value={userFilter} onValueChange={setUserFilter}>
                <SelectTrigger className="w-[180px]">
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

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon">
                  <ArrowUpDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => { setSortBy('date'); setSortOrder('desc') }}>
                  Latest First
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => { setSortBy('date'); setSortOrder('asc') }}>
                  Oldest First
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => { setSortBy('user'); setSortOrder('asc') }}>
                  User (A-Z)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => { setSortBy('user'); setSortOrder('desc') }}>
                  User (Z-A)
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => { setSortBy('type'); setSortOrder('asc') }}>
                  Type (A-Z)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => { setSortBy('type'); setSortOrder('desc') }}>
                  Type (Z-A)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Summary */}
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <Users className="h-4 w-4" />
              {groupedData.length} {groupedData.length === 1 ? 'User' : 'Users'}
            </span>
            <span className="flex items-center gap-1">
              <Package className="h-4 w-4" />
              {groupedData.reduce((sum, u) => sum + u.requests.length, 0)} Requests
            </span>
            <span className="flex items-center gap-1">
              <FileText className="h-4 w-4" />
              {totalDocuments} {totalDocuments === 1 ? 'Document' : 'Documents'}
            </span>
          </div>
          {(typeFilter !== 'all' || userFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setTypeFilter('all')
                setUserFilter('all')
                setStatusFilter('all')
                setSearchQuery('')
              }}
            >
              Clear Filters
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-[50px]"></TableHead>
              <TableHead>User / Request / Document</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Date Range</TableHead>
              <TableHead>Size</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groupedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8">
                  <FileText className="mx-auto h-8 w-8 text-gray-400 mb-2" />
                  <p className="text-muted-foreground">No documents found</p>
                </TableCell>
              </TableRow>
            ) : (
              groupedData.map((userGroup) => (
                <React.Fragment key={userGroup.userId}>
                  {/* User Row */}
                  <TableRow
                    className="bg-muted/30 hover:bg-muted/50 cursor-pointer font-medium transition-all duration-200 ease-in-out"
                    onClick={() => toggleUserExpansion(userGroup.userId)}
                  >
                    <TableCell>
                      <Button variant="ghost" size="sm" className="p-0 h-auto">
                        <div className={`transition-transform duration-200 ease-in-out ${
                          expandedUsers.has(userGroup.userId) ? 'rotate-90' : 'rotate-0'
                        }`}>
                          <ChevronRight className="h-4 w-4" />
                        </div>
                      </Button>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <div className="font-medium">{userGroup.userName}</div>
                          <div className="text-xs text-muted-foreground">{userGroup.userEmail}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell colSpan={5}>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Badge variant="outline">
                          {userGroup.requests.length} {userGroup.requests.length === 1 ? 'Request' : 'Requests'}
                        </Badge>
                        <span>•</span>
                        <span>
                          {userGroup.requests.reduce((sum, req) => sum + req.documents.length, 0)} Documents
                        </span>
                      </div>
                    </TableCell>
                    <TableCell></TableCell>
                  </TableRow>

                  {/* Expanded User Content */}
                  {expandedUsers.has(userGroup.userId) && (
                    <React.Fragment key={`user-content-${userGroup.userId}`}>
                      {userGroup.requests.map((request, requestIndex) => (
                    <React.Fragment key={`${userGroup.userId}-${request.requestId}`}>
                      {/* Request Row */}
                      <TableRow
                        className="hover:bg-muted/20 cursor-pointer transition-all duration-150 ease-in-out"
                        style={{
                          animation: `slideInFromTop 0.3s ease-out ${requestIndex * 50}ms both`
                        }}
                        onClick={() => toggleRequestExpansion(userGroup.userId, request.requestId)}
                      >
                        <TableCell className="pl-8">
                          <Button variant="ghost" size="sm" className="p-0 h-auto">
                            <div className={`transition-transform duration-150 ease-in-out ${
                              expandedRequests.has(`${userGroup.userId}-${request.requestId}`) ? 'rotate-90' : 'rotate-0'
                            }`}>
                              <ChevronRight className="h-3 w-3" />
                            </div>
                          </Button>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2 pl-4">
                            <Package className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium">Leave Request</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge className={getLeaveTypeColor(request.requestType)}>
                            {request.requestType.charAt(0).toUpperCase() + request.requestType.slice(1)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className={getStatusColor(request.requestStatus)}>
                            {request.requestStatus.charAt(0).toUpperCase() + request.requestStatus.slice(1)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {request.requestStartDate && request.requestEndDate ? (
                            <div className="text-sm">
                              {request.requestStartDate === request.requestEndDate ? (
                                format(new Date(request.requestStartDate), 'MMM d, yyyy')
                              ) : (
                                <>
                                  {format(new Date(request.requestStartDate), 'MMM d')} -
                                  {format(new Date(request.requestEndDate), 'MMM d, yyyy')}
                                </>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-sm">Not specified</span>
                          )}
                        </TableCell>
                        <TableCell colSpan={2}>
                          <span className="text-sm text-muted-foreground">
                            {request.documents.length} {request.documents.length === 1 ? 'Document' : 'Documents'}
                          </span>
                        </TableCell>
                        <TableCell></TableCell>
                      </TableRow>

                      {/* Document Rows */}
                      {expandedRequests.has(`${userGroup.userId}-${request.requestId}`) &&
                        request.documents.map((doc, docIndex) => (
                          <TableRow
                            key={doc.id}
                            className="hover:bg-muted/10 transition-all duration-100 ease-in-out"
                            style={{
                              animation: `slideInFromLeft 0.25s ease-out ${docIndex * 75}ms both`
                            }}
                          >
                            <TableCell></TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2 pl-12">
                                {getFileIcon(doc.mime_type)}
                                <div>
                                  <div className="text-sm font-medium">{doc.original_filename}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {doc.mime_type.split('/')[1]?.toUpperCase()}
                                  </div>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                            <TableCell>
                              <span className="text-sm">{formatFileSize(doc.file_size)}</span>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm">
                                {format(new Date(doc.created_at), 'MMM d, yyyy')}
                              </span>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center justify-end gap-2">
                                {doc.mime_type.startsWith('image/') || doc.mime_type === 'application/pdf' ? (
                                  <Dialog>
                                    <DialogTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="transition-all duration-200 hover:scale-105 hover:bg-blue-50 hover:text-blue-600"
                                      >
                                        <Eye className="h-4 w-4" />
                                      </Button>
                                    </DialogTrigger>
                                    <DialogContent className="max-w-4xl max-h-[90vh]">
                                      <DialogHeader>
                                        <DialogTitle className="flex items-center gap-2">
                                          {getFileIcon(doc.mime_type)}
                                          <span>{doc.original_filename}</span>
                                        </DialogTitle>
                                      </DialogHeader>
                                      <ScrollArea className="h-[calc(90vh-120px)]">
                                        {doc.mime_type.startsWith('image/') ? (
                                          <img
                                            src={doc.file_url}
                                            alt={doc.original_filename}
                                            className="w-full h-auto"
                                          />
                                        ) : doc.mime_type === 'application/pdf' ? (
                                          <iframe
                                            src={doc.file_url}
                                            className="w-full h-[calc(90vh-120px)]"
                                            title={doc.original_filename}
                                          />
                                        ) : null}
                                      </ScrollArea>
                                    </DialogContent>
                                  </Dialog>
                                ) : null}

                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="transition-all duration-200 hover:scale-105 hover:bg-green-50 hover:text-green-600"
                                  onClick={() => downloadFile(doc.file_url, doc.original_filename)}
                                >
                                  <Download className="h-4 w-4" />
                                </Button>

                                {canDeleteDocument(doc.user_id) && (
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="transition-all duration-200 hover:scale-105 hover:bg-red-50 hover:text-red-600"
                                        disabled={isDeleting === doc.id}
                                      >
                                        <Trash2 className="h-4 w-4 text-red-600" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Delete Document</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          Are you sure you want to delete "{doc.original_filename}"?
                                          This action cannot be undone.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction
                                          onClick={() => deleteDocument(
                                            doc.id,
                                            doc.metadata?.storage_path || doc.original_filename
                                          )}
                                          className="bg-red-600 hover:bg-red-700"
                                        >
                                          Delete
                                        </AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                    </React.Fragment>
                  ))}
                      </React.Fragment>
                    )}
                </React.Fragment>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}