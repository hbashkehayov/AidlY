import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { DocumentsTable } from '@/components/documents/documents-table'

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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FileText, Upload, Clock, CheckCircle } from 'lucide-react'

async function getUserDocuments(userId: string, userRole: string): Promise<DocumentRecord[]> {
  const supabase = await createClient()

  // First, let's fetch documents and then manually join with leave_requests to ensure we get the data
  let documentsQuery = supabase
    .from('leave_documents')
    .select(`
      id,
      user_id,
      leave_request_id,
      file_url,
      original_filename,
      file_size,
      mime_type,
      leave_type,
      start_date,
      end_date,
      created_at,
      updated_at,
      metadata,
      user:profiles!leave_documents_user_id_fkey(full_name, email, role)
    `)
    .order('created_at', { ascending: false })

  if (userRole === 'employee') {
    documentsQuery = documentsQuery.eq('user_id', userId)
  } else if (userRole === 'team_lead' || userRole === 'team_leader') {
    // Team leads have no access to documents - restrict to their own only
    documentsQuery = documentsQuery.eq('user_id', userId)
  }
  // Only admin and accountant can see all documents (no additional filter needed)

  const { data: documents, error: documentsError } = await documentsQuery

  if (documentsError) {
    console.error('Error fetching documents:', documentsError)
    return []
  }

  if (!documents || documents.length === 0) {
    return []
  }

  // Get all unique leave request IDs that exist
  const leaveRequestIds = documents
    .map(doc => doc.leave_request_id)
    .filter(id => id !== null && id !== undefined)

  let leaveRequests: any[] = []

  if (leaveRequestIds.length > 0) {
    // Fetch all associated leave requests
    const { data: leaveRequestsData, error: leaveRequestsError } = await supabase
      .from('leave_requests')
      .select('id, status, start_date, end_date, type, working_days, user_id, approver_id, approved_at, note')
      .in('id', leaveRequestIds)

    if (leaveRequestsError) {
      console.error('Error fetching leave requests:', leaveRequestsError)
    } else {
      leaveRequests = leaveRequestsData || []
    }
  }

  // Will create map after we have all the data

  // Enhanced debug logging
  console.log('=== DOCUMENTS DEBUG ===')
  console.log('Total documents found:', documents.length)
  console.log('Documents with leave_request_id:', documents.filter(d => d.leave_request_id).length)
  console.log('Documents without leave_request_id:', documents.filter(d => !d.leave_request_id).length)

  // Log all documents' basic info
  documents.forEach((doc, index) => {
    console.log(`Document ${index + 1}:`, {
      id: doc.id,
      filename: doc.original_filename,
      leave_request_id: doc.leave_request_id,
      leave_type: doc.leave_type,
      doc_start_date: doc.start_date,
      doc_end_date: doc.end_date,
      user_id: doc.user_id
    })
  })

  console.log('Unique leave request IDs to fetch:', leaveRequestIds)
  console.log('Leave requests fetched:', leaveRequests.length)

  // Log all fetched leave requests
  leaveRequests.forEach((req, index) => {
    console.log(`Leave Request ${index + 1}:`, {
      id: req.id,
      status: req.status,
      type: req.type,
      start_date: req.start_date,
      end_date: req.end_date,
      working_days: req.working_days,
      user_id: req.user_id
    })
  })

  // Alternative approach: If no leave_request_id links exist, try to find by user and dates
  if (leaveRequestIds.length === 0) {
    console.log('No leave_request_id links found, trying to match by user and dates...')

    // Get all leave requests for users who have documents
    const userIds = [...new Set(documents.map(doc => doc.user_id))]
    const { data: allUserLeaveRequests, error: allRequestsError } = await supabase
      .from('leave_requests')
      .select('id, status, start_date, end_date, type, working_days, user_id, approver_id, approved_at, note')
      .in('user_id', userIds)

    if (allRequestsError) {
      console.error('Error fetching all user leave requests:', allRequestsError)
    } else {
      console.log('All leave requests for document users:', allUserLeaveRequests?.length || 0)
      leaveRequests = allUserLeaveRequests || []
    }
  }

  // Create a map for quick lookup
  const leaveRequestMap = new Map(leaveRequests.map(req => [req.id, req]))

  // Combine the data
  return documents.map(doc => {
    let leaveRequest = null

    if (doc.leave_request_id) {
      // Direct link exists
      leaveRequest = leaveRequestMap.get(doc.leave_request_id)
    } else {
      // Try to parse dates and info from filename if available
      let parsedStartDate = doc.start_date
      let parsedEndDate = doc.end_date
      let parsedType = doc.leave_type

      // Parse filename pattern: sick-note-Name-YYYY-MM-DD-YYYY-MM-DD
      const filenameMatch = doc.original_filename.match(/^(sick-note|leave)-([^-]+)-(\d{4}-\d{2}-\d{2})-(\d{4}-\d{2}-\d{2})/)
      if (filenameMatch) {
        const [, fileType, , fileStartDate, fileEndDate] = filenameMatch
        parsedStartDate = parsedStartDate || fileStartDate
        parsedEndDate = parsedEndDate || fileEndDate
        if (fileType === 'sick-note') {
          parsedType = 'sick'
        }
      }

      // Try to find by matching user, type, and dates (using parsed dates if available)
      leaveRequest = leaveRequests.find(req =>
        req.user_id === doc.user_id &&
        req.type === parsedType &&
        req.start_date === parsedStartDate &&
        req.end_date === parsedEndDate
      )

      if (!leaveRequest && parsedStartDate && parsedEndDate) {
        // Try to find by user and overlapping dates
        leaveRequest = leaveRequests.find(req =>
          req.user_id === doc.user_id &&
          req.type === parsedType &&
          new Date(req.start_date) <= new Date(parsedEndDate) &&
          new Date(req.end_date) >= new Date(parsedStartDate)
        )
      }

      if (!leaveRequest) {
        // Last resort: try any leave request for the same user and type
        leaveRequest = leaveRequests.find(req =>
          req.user_id === doc.user_id &&
          req.type === parsedType
        )
      }

      // Log the parsing attempt
      if (documents.indexOf(doc) < 3) {
        console.log(`Filename parsing for "${doc.original_filename}":`, {
          parsed_type: parsedType,
          parsed_start_date: parsedStartDate,
          parsed_end_date: parsedEndDate,
          original_start_date: doc.start_date,
          original_end_date: doc.end_date,
          matching_attempts: {
            exact_match: false,
            overlap_match: !!leaveRequest,
            user_type_match: !!leaveRequest
          }
        })
      }
    }

    const result = {
      ...doc,
      user: Array.isArray(doc.user) ? doc.user[0] : doc.user,
      leave_request: leaveRequest || null
    }

    // Log the final mapping for first few documents
    if (documents.indexOf(doc) < 3) {
      // Show available leave requests for this user
      const userLeaveRequests = leaveRequests.filter(req => req.user_id === doc.user_id)

      console.log(`Final document ${documents.indexOf(doc) + 1} mapping:`, {
        document_id: doc.id,
        filename: doc.original_filename,
        user_id: doc.user_id,
        document_type: doc.leave_type,
        document_dates: doc.start_date && doc.end_date ? `${doc.start_date} to ${doc.end_date}` : 'None',
        has_leave_request_link: !!doc.leave_request_id,
        found_leave_request: !!leaveRequest,
        leave_request_status: leaveRequest?.status,
        leave_request_dates: leaveRequest ? `${leaveRequest.start_date} to ${leaveRequest.end_date}` : 'N/A',
        available_user_requests: userLeaveRequests.map(req => ({
          id: req.id,
          type: req.type,
          status: req.status,
          dates: `${req.start_date} to ${req.end_date}`
        }))
      })
    }

    return result
  })
}

async function getDocumentStats(userId: string, userRole: string) {
  const supabase = await createClient()

  let query = supabase
    .from('leave_documents')
    .select('id, created_at, leave_request:leave_requests(status)')

  if (userRole === 'employee') {
    query = query.eq('user_id', userId)
  }

  const { data: documents } = await query

  if (!documents) return { total: 0, pending: 0, approved: 0, recent: 0 }

  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  // Fix the data structure for stats calculation
  const processedDocuments = (documents as any[])?.map(doc => ({
    ...doc,
    leave_request: Array.isArray(doc.leave_request) ? doc.leave_request[0] : doc.leave_request
  })) || []

  return {
    total: processedDocuments.length,
    pending: processedDocuments.filter(d => d.leave_request?.status === 'pending').length,
    approved: processedDocuments.filter(d => d.leave_request?.status === 'approved').length,
    recent: processedDocuments.filter(d => new Date(d.created_at) > thirtyDaysAgo).length,
  }
}

export default async function DocumentsPage() {
  const user = await getCurrentUser()

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <FileText className="mx-auto h-12 w-12 text-gray-400 mb-4" />
          <h2 className="text-lg font-medium">Access Denied</h2>
          <p className="text-muted-foreground">Please log in to view your documents.</p>
        </div>
      </div>
    )
  }

  const [documents, stats] = await Promise.all([
    getUserDocuments(user.id, user.role),
    getDocumentStats(user.id, user.role)
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Documents</h1>
        <p className="text-muted-foreground">
          {user.role === 'employee' || user.role === 'team_lead' || user.role === 'team_leader'
            ? "View and manage your leave-related documents"
            : "View and manage leave documents across the organization"
          }
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Documents</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-xs text-muted-foreground">
              Across all leave requests
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Review</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.pending}</div>
            <p className="text-xs text-muted-foreground">
              Awaiting approval
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Approved</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.approved}</div>
            <p className="text-xs text-muted-foreground">
              Processed requests
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Recent</CardTitle>
            <Upload className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.recent}</div>
            <p className="text-xs text-muted-foreground">
              Last 30 days
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Documents List */}
      <Card>
        <CardHeader>
          <CardTitle>Leave Documents</CardTitle>
          <CardDescription>
            All documents associated with leave requests
          </CardDescription>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="mx-auto h-12 w-12 text-gray-400 mb-4" />
              <h3 className="text-lg font-medium">No documents found</h3>
              <p className="text-muted-foreground">
                Documents will appear here when you submit leave requests with attachments.
              </p>
            </div>
          ) : (
            <DocumentsTable
              documents={documents}
              userRole={user.role}
              currentUserId={user.id}
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}