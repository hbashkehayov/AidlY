import { NextRequest } from 'next/server'
import { POST, DELETE } from '@/app/api/leave-requests/upload/route'
import { createClient } from '@/lib/supabase/server'

// Mock dependencies
jest.mock('@/lib/supabase/server')

const mockCreateClient = createClient as jest.MockedFunction<typeof createClient>

// Mock File class for testing
class MockFile implements File {
  constructor(
    public name: string,
    public size: number,
    public type: string,
    private content: ArrayBuffer = new ArrayBuffer(0)
  ) {}

  arrayBuffer(): Promise<ArrayBuffer> {
    return Promise.resolve(this.content)
  }

  slice(): Blob { return new Blob() }
  stream(): ReadableStream<Uint8Array> { return new ReadableStream() }
  text(): Promise<string> { return Promise.resolve('') }
  lastModified: number = Date.now()
  webkitRelativePath: string = ''
}

global.File = MockFile as any

describe('/api/leave-requests/upload', () => {
  let mockSupabase: any
  const mockUser = { id: 'user-123', email: 'user@example.com' }

  beforeEach(() => {
    jest.clearAllMocks()

    // Mock Supabase client
    mockSupabase = {
      auth: {
        getUser: jest.fn()
      },
      storage: {
        from: jest.fn().mockReturnThis(),
        upload: jest.fn(),
        getPublicUrl: jest.fn(),
        remove: jest.fn()
      },
      from: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn()
    }
    mockCreateClient.mockResolvedValue(mockSupabase)
  })

  describe('POST /api/leave-requests/upload', () => {
    beforeEach(() => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: mockUser },
        error: null
      })
    })

    it('should require authentication', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Unauthorized' }
      })

      const formData = new FormData()
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.error).toBe('Unauthorized')
    })

    it('should require files in request', async () => {
      const formData = new FormData()
      formData.append('leaveType', 'sick')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.error).toBe('No files provided')
    })

    it('should validate leave type', async () => {
      const file = new MockFile('test.pdf', 1024, 'application/pdf')
      const formData = new FormData()
      formData.append('files', file)
      formData.append('leaveType', 'vacation')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.error).toBe('Invalid leave type for file upload')
    })

    it('should validate file types', async () => {
      const file = new MockFile('test.txt', 1024, 'text/plain')
      const formData = new FormData()
      formData.append('files', file)
      formData.append('leaveType', 'sick')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.error).toBe('File type text/plain is not allowed. Please upload PNG, JPEG, PDF, or CSV files only.')
    })

    it('should validate file size', async () => {
      const largeFile = new MockFile('large.pdf', 6 * 1024 * 1024, 'application/pdf') // 6MB
      const formData = new FormData()
      formData.append('files', largeFile)
      formData.append('leaveType', 'sick')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.error).toBe('File large.pdf is too large. Maximum size is 5MB.')
    })

    it('should successfully upload valid files', async () => {
      const file = new MockFile('medical-cert.pdf', 1024, 'application/pdf')
      const formData = new FormData()
      formData.append('files', file)
      formData.append('leaveType', 'sick')

      // Mock successful storage upload
      mockSupabase.storage.upload.mockResolvedValue({
        data: { path: 'user-123/sick/123456789-abc123.pdf' },
        error: null
      })

      // Mock public URL generation
      mockSupabase.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.supabase.com/bucket/leave-documents/user-123/sick/123456789-abc123.pdf' }
      })

      // Mock database insert
      mockSupabase.single.mockResolvedValue({
        data: {
          id: 'doc-123',
          created_at: '2024-09-18T10:00:00Z'
        },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.message).toBe('Files uploaded successfully')
      expect(data.files).toHaveLength(1)
      expect(data.files[0]).toEqual({
        id: 'doc-123',
        originalName: 'medical-cert.pdf',
        fileName: expect.stringMatching(/user-123\/sick\/\d+-[a-z0-9]+\.pdf/),
        url: 'https://storage.supabase.com/bucket/leave-documents/user-123/sick/123456789-abc123.pdf',
        size: 1024,
        type: 'application/pdf',
        uploadedAt: '2024-09-18T10:00:00Z'
      })

      // Verify storage upload was called
      expect(mockSupabase.storage.from).toHaveBeenCalledWith('leave-documents')
      expect(mockSupabase.storage.upload).toHaveBeenCalledWith(
        expect.stringMatching(/user-123\/sick\/\d+-[a-z0-9]+\.pdf/),
        expect.any(ArrayBuffer),
        {
          cacheControl: '3600',
          upsert: false,
          contentType: 'application/pdf'
        }
      )

      // Verify database insert
      expect(mockSupabase.from).toHaveBeenCalledWith('leave_documents')
      expect(mockSupabase.insert).toHaveBeenCalledWith({
        user_id: 'user-123',
        file_url: 'https://storage.supabase.com/bucket/leave-documents/user-123/sick/123456789-abc123.pdf',
        original_filename: 'medical-cert.pdf',
        file_size: 1024,
        mime_type: 'application/pdf',
        leave_type: 'sick',
        leave_request_id: null,
        metadata: {
          upload_timestamp: expect.any(String),
          storage_path: expect.stringMatching(/user-123\/sick\/\d+-[a-z0-9]+\.pdf/)
        }
      })
    })

    it('should handle storage upload failure', async () => {
      const file = new MockFile('test.pdf', 1024, 'application/pdf')
      const formData = new FormData()
      formData.append('files', file)
      formData.append('leaveType', 'sick')

      mockSupabase.storage.upload.mockResolvedValue({
        data: null,
        error: { message: 'Storage quota exceeded' }
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data.error).toBe('Failed to upload file test.pdf: Storage quota exceeded')
    })

    it('should handle database insert failure and cleanup uploaded file', async () => {
      const file = new MockFile('test.pdf', 1024, 'application/pdf')
      const formData = new FormData()
      formData.append('files', file)
      formData.append('leaveType', 'sick')

      // Mock successful storage upload
      mockSupabase.storage.upload.mockResolvedValue({
        data: { path: 'user-123/sick/123456789-abc123.pdf' },
        error: null
      })

      mockSupabase.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.supabase.com/file.pdf' }
      })

      // Mock database insert failure
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: {
          message: 'Database constraint violation',
          details: 'Foreign key constraint failed',
          hint: 'Check user_id',
          code: '23503'
        }
      })

      // Mock file cleanup
      mockSupabase.storage.remove.mockResolvedValue({ error: null })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data.error).toBe('Failed to save document record for test.pdf: Database constraint violation')

      // Verify cleanup was attempted
      expect(mockSupabase.storage.remove).toHaveBeenCalledWith([
        expect.stringMatching(/user-123\/sick\/\d+-[a-z0-9]+\.pdf/)
      ])
    })

    it('should handle multiple files upload', async () => {
      const file1 = new MockFile('cert1.pdf', 1024, 'application/pdf')
      const file2 = new MockFile('cert2.png', 2048, 'image/png')
      const formData = new FormData()
      formData.append('files', file1)
      formData.append('files', file2)
      formData.append('leaveType', 'maternity')

      // Mock storage and database operations for both files
      mockSupabase.storage.upload.mockResolvedValueOnce({
        data: { path: 'path1' },
        error: null
      }).mockResolvedValueOnce({
        data: { path: 'path2' },
        error: null
      })

      mockSupabase.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.url' }
      })

      mockSupabase.single.mockResolvedValueOnce({
        data: { id: 'doc-1', created_at: '2024-09-18T10:00:00Z' },
        error: null
      }).mockResolvedValueOnce({
        data: { id: 'doc-2', created_at: '2024-09-18T10:01:00Z' },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.files).toHaveLength(2)
      expect(mockSupabase.storage.upload).toHaveBeenCalledTimes(2)
      expect(mockSupabase.insert).toHaveBeenCalledTimes(2)
    })

    it('should handle unexpected errors', async () => {
      mockCreateClient.mockRejectedValue(new Error('Database connection failed'))

      const file = new MockFile('test.pdf', 1024, 'application/pdf')
      const formData = new FormData()
      formData.append('files', file)
      formData.append('leaveType', 'sick')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data.error).toBe('Internal server error')
    })
  })

  describe('DELETE /api/leave-requests/upload', () => {
    beforeEach(() => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: mockUser },
        error: null
      })
    })

    it('should require authentication', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Unauthorized' }
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload?fileName=test.pdf', {
        method: 'DELETE'
      })

      const response = await DELETE(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.error).toBe('Unauthorized')
    })

    it('should require fileName parameter', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'DELETE'
      })

      const response = await DELETE(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.error).toBe('File name is required')
    })

    it('should validate file ownership', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload?fileName=other-user/file.pdf', {
        method: 'DELETE'
      })

      const response = await DELETE(request)
      const data = await response.json()

      expect(response.status).toBe(403)
      expect(data.error).toBe('Unauthorized to delete this file')
    })

    it('should successfully delete owned file', async () => {
      mockSupabase.storage.remove.mockResolvedValue({ error: null })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload?fileName=user-123/sick/file.pdf', {
        method: 'DELETE'
      })

      const response = await DELETE(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.message).toBe('File deleted successfully')
      expect(mockSupabase.storage.from).toHaveBeenCalledWith('leave-documents')
      expect(mockSupabase.storage.remove).toHaveBeenCalledWith(['user-123/sick/file.pdf'])
    })

    it('should handle storage deletion failure', async () => {
      mockSupabase.storage.remove.mockResolvedValue({
        error: { message: 'File not found' }
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload?fileName=user-123/sick/file.pdf', {
        method: 'DELETE'
      })

      const response = await DELETE(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data.error).toBe('Failed to delete file')
    })

    it('should handle unexpected errors', async () => {
      mockCreateClient.mockRejectedValue(new Error('Connection failed'))

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload?fileName=user-123/sick/file.pdf', {
        method: 'DELETE'
      })

      const response = await DELETE(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data.error).toBe('Internal server error')
    })
  })
})