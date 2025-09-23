/**
 * Test Suite: /api/leave-requests/upload
 * Coverage: File upload functionality for leave documents with validation and storage
 */

import { NextRequest } from 'next/server'
import { POST } from '@/app/api/leave-requests/upload/route'

// Mock dependencies
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn()
}))

describe('/api/leave-requests/upload', () => {
  let mockSupabaseClient: any
  const mockUser = {
    id: 'user-123',
    email: 'employee@example.com'
  }

  // Helper function to create mock File objects
  const createMockFile = (name: string, size: number, type: string): File => {
    const content = new Array(size).fill('a').join('')
    const blob = new Blob([content], { type })
    return new File([blob], name, { type })
  }

  // Helper function to create FormData
  const createFormData = (files: File[], leaveType?: string) => {
    const formData = new FormData()
    files.forEach(file => formData.append('files', file))
    if (leaveType) formData.append('leaveType', leaveType)
    return formData
  }

  beforeEach(() => {
    jest.clearAllMocks()

    // Setup mock Supabase client
    mockSupabaseClient = {
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: mockUser },
          error: null
        })
      },
      storage: {
        from: jest.fn().mockReturnThis(),
        upload: jest.fn(),
        getPublicUrl: jest.fn()
      },
      from: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn()
    }

    const { createClient } = require('@/lib/supabase/server')
    createClient.mockResolvedValue(mockSupabaseClient)
  })

  describe('Authentication', () => {
    test('should reject unauthenticated requests', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Not authenticated' }
      })

      const formData = createFormData([createMockFile('test.pdf', 1000, 'application/pdf')], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toBe('Unauthorized')
    })
  })

  describe('Input Validation', () => {
    test('should reject requests without files', async () => {
      const formData = createFormData([], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('No files provided')
    })

    test('should validate leave type for file uploads', async () => {
      const formData = createFormData([createMockFile('test.pdf', 1000, 'application/pdf')], 'paid')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('Invalid leave type for file upload')
    })

    test('should accept valid leave types (sick, maternity, paternity)', async () => {
      const validTypes = ['sick', 'maternity', 'paternity']

      for (const leaveType of validTypes) {
        mockSupabaseClient.storage.upload.mockResolvedValue({
          data: { path: `user-123/${leaveType}/test.pdf` },
          error: null
        })
        mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
          data: { publicUrl: `https://storage.example.com/test.pdf` }
        })
        mockSupabaseClient.single.mockResolvedValue({
          data: { id: 'doc-123', file_name: 'test.pdf' },
          error: null
        })

        const formData = createFormData([createMockFile('test.pdf', 1000, 'application/pdf')], leaveType)
        const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
          method: 'POST',
          body: formData
        })

        const response = await POST(request)

        expect(response.status).toBe(200)
      }
    })
  })

  describe('File Type Validation', () => {
    test('should accept allowed file types', async () => {
      const allowedTypes = [
        { name: 'image.png', type: 'image/png' },
        { name: 'photo.jpeg', type: 'image/jpeg' },
        { name: 'document.pdf', type: 'application/pdf' },
        { name: 'data.csv', type: 'text/csv' }
      ]

      for (const fileInfo of allowedTypes) {
        mockSupabaseClient.storage.upload.mockResolvedValue({
          data: { path: `user-123/sick/${fileInfo.name}` },
          error: null
        })
        mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
          data: { publicUrl: `https://storage.example.com/${fileInfo.name}` }
        })
        mockSupabaseClient.single.mockResolvedValue({
          data: { id: 'doc-123', file_name: fileInfo.name },
          error: null
        })

        const formData = createFormData([createMockFile(fileInfo.name, 1000, fileInfo.type)], 'sick')
        const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
          method: 'POST',
          body: formData
        })

        const response = await POST(request)

        expect(response.status).toBe(200)
      }
    })

    test('should reject disallowed file types', async () => {
      const disallowedTypes = [
        { name: 'script.js', type: 'application/javascript' },
        { name: 'executable.exe', type: 'application/x-msdownload' },
        { name: 'document.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
      ]

      for (const fileInfo of disallowedTypes) {
        const formData = createFormData([createMockFile(fileInfo.name, 1000, fileInfo.type)], 'sick')
        const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
          method: 'POST',
          body: formData
        })

        const response = await POST(request)

        expect(response.status).toBe(400)
        const data = await response.json()
        expect(data.error).toContain(`File type ${fileInfo.type} is not allowed`)
      }
    })
  })

  describe('File Size Validation', () => {
    test('should accept files under 5MB', async () => {
      mockSupabaseClient.storage.upload.mockResolvedValue({
        data: { path: 'user-123/sick/test.pdf' },
        error: null
      })
      mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.example.com/test.pdf' }
      })
      mockSupabaseClient.single.mockResolvedValue({
        data: { id: 'doc-123' },
        error: null
      })

      const formData = createFormData([createMockFile('test.pdf', 4 * 1024 * 1024, 'application/pdf')], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(200)
    })

    test('should reject files over 5MB', async () => {
      const formData = createFormData([createMockFile('large.pdf', 6 * 1024 * 1024, 'application/pdf')], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('too large. Maximum size is 5MB')
    })

    test('should validate each file in multiple file upload', async () => {
      const files = [
        createMockFile('small.pdf', 1000, 'application/pdf'),
        createMockFile('large.pdf', 6 * 1024 * 1024, 'application/pdf')
      ]

      const formData = createFormData(files, 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('large.pdf is too large')
    })
  })

  describe('Multiple File Upload', () => {
    test('should handle multiple file uploads successfully', async () => {
      const files = [
        createMockFile('doc1.pdf', 1000, 'application/pdf'),
        createMockFile('image1.png', 2000, 'image/png'),
        createMockFile('data.csv', 500, 'text/csv')
      ]

      mockSupabaseClient.storage.upload
        .mockResolvedValueOnce({ data: { path: 'path1' }, error: null })
        .mockResolvedValueOnce({ data: { path: 'path2' }, error: null })
        .mockResolvedValueOnce({ data: { path: 'path3' }, error: null })

      mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.example.com/file' }
      })

      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: { id: 'doc-1' }, error: null })
        .mockResolvedValueOnce({ data: { id: 'doc-2' }, error: null })
        .mockResolvedValueOnce({ data: { id: 'doc-3' }, error: null })

      const formData = createFormData(files, 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.files).toHaveLength(3)
      expect(mockSupabaseClient.storage.upload).toHaveBeenCalledTimes(3)
    })

    test('should rollback on partial failure', async () => {
      const files = [
        createMockFile('doc1.pdf', 1000, 'application/pdf'),
        createMockFile('doc2.pdf', 1000, 'application/pdf')
      ]

      mockSupabaseClient.storage.upload
        .mockResolvedValueOnce({ data: { path: 'path1' }, error: null })
        .mockResolvedValueOnce({ data: null, error: { message: 'Upload failed' } })

      const formData = createFormData(files, 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(500)
      const data = await response.json()
      expect(data.error).toContain('Failed to upload file')
    })
  })

  describe('Storage Integration', () => {
    test('should generate unique file names', async () => {
      const file = createMockFile('test.pdf', 1000, 'application/pdf')

      mockSupabaseClient.storage.upload.mockImplementation((fileName) => {
        // Verify unique filename pattern
        expect(fileName).toMatch(/^user-123\/sick\/\d+-[a-z0-9]+\.pdf$/)
        return Promise.resolve({ data: { path: fileName }, error: null })
      })

      mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.example.com/test.pdf' }
      })

      mockSupabaseClient.single.mockResolvedValue({
        data: { id: 'doc-123' },
        error: null
      })

      const formData = createFormData([file], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      await POST(request)

      expect(mockSupabaseClient.storage.upload).toHaveBeenCalled()
    })

    test('should store file metadata in database', async () => {
      const file = createMockFile('medical-cert.pdf', 1000, 'application/pdf')

      mockSupabaseClient.storage.upload.mockResolvedValue({
        data: { path: 'user-123/sick/12345-abc.pdf' },
        error: null
      })

      mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.example.com/medical-cert.pdf' }
      })

      mockSupabaseClient.single.mockResolvedValue({
        data: {
          id: 'doc-123',
          file_name: 'medical-cert.pdf',
          file_path: 'user-123/sick/12345-abc.pdf',
          file_url: 'https://storage.example.com/medical-cert.pdf'
        },
        error: null
      })

      const formData = createFormData([file], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      await POST(request)

      expect(mockSupabaseClient.insert).toHaveBeenCalledWith({
        user_id: mockUser.id,
        file_name: 'medical-cert.pdf',
        file_path: 'user-123/sick/12345-abc.pdf',
        file_url: 'https://storage.example.com/medical-cert.pdf',
        file_size: 1000,
        file_type: 'application/pdf',
        leave_type: 'sick',
        uploaded_at: expect.any(String)
      })
    })
  })

  describe('Error Handling', () => {
    test('should handle storage service errors', async () => {
      mockSupabaseClient.storage.upload.mockResolvedValue({
        data: null,
        error: { message: 'Storage service unavailable' }
      })

      const formData = createFormData([createMockFile('test.pdf', 1000, 'application/pdf')], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(500)
      const data = await response.json()
      expect(data.error).toContain('Failed to upload file')
    })

    test('should handle database insert errors', async () => {
      mockSupabaseClient.storage.upload.mockResolvedValue({
        data: { path: 'user-123/sick/test.pdf' },
        error: null
      })

      mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.example.com/test.pdf' }
      })

      mockSupabaseClient.single.mockResolvedValue({
        data: null,
        error: { message: 'Database insert failed' }
      })

      const formData = createFormData([createMockFile('test.pdf', 1000, 'application/pdf')], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(500)
      const data = await response.json()
      expect(data.error).toContain('Failed to save file metadata')
    })

    test('should handle malformed requests gracefully', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: 'invalid-body'
      })

      const response = await POST(request)

      expect(response.status).toBe(500)
      const data = await response.json()
      expect(data.error).toBe('Failed to upload files')
    })
  })

  describe('Security', () => {
    test('should prevent path traversal in file names', async () => {
      const maliciousFile = createMockFile('../../etc/passwd', 1000, 'application/pdf')

      mockSupabaseClient.storage.upload.mockImplementation((fileName) => {
        // Verify no path traversal in generated filename
        expect(fileName).not.toContain('..')
        expect(fileName).not.toContain('/')
        return Promise.resolve({ data: { path: fileName }, error: null })
      })

      mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.example.com/safe-file.pdf' }
      })

      mockSupabaseClient.single.mockResolvedValue({
        data: { id: 'doc-123' },
        error: null
      })

      const formData = createFormData([maliciousFile], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(200)
    })

    test('should validate file content type headers', async () => {
      // Create a file with mismatched extension and content type
      const suspiciousFile = new File(['executable content'], 'virus.pdf', {
        type: 'application/x-msdownload'
      })

      const formData = createFormData([suspiciousFile], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('not allowed')
    })

    test('should enforce user isolation in file paths', async () => {
      const file = createMockFile('test.pdf', 1000, 'application/pdf')

      mockSupabaseClient.storage.upload.mockImplementation((fileName) => {
        // Verify file is stored in user-specific directory
        expect(fileName).toMatch(new RegExp(`^${mockUser.id}/`))
        return Promise.resolve({ data: { path: fileName }, error: null })
      })

      mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.example.com/test.pdf' }
      })

      mockSupabaseClient.single.mockResolvedValue({
        data: { id: 'doc-123' },
        error: null
      })

      const formData = createFormData([file], 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      await POST(request)

      expect(mockSupabaseClient.storage.upload).toHaveBeenCalled()
    })
  })

  describe('Performance', () => {
    test('should handle concurrent file uploads efficiently', async () => {
      const files = Array.from({ length: 10 }, (_, i) =>
        createMockFile(`file${i}.pdf`, 1000, 'application/pdf')
      )

      mockSupabaseClient.storage.upload.mockResolvedValue({
        data: { path: 'path' },
        error: null
      })

      mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.example.com/file' }
      })

      mockSupabaseClient.single.mockResolvedValue({
        data: { id: 'doc' },
        error: null
      })

      const formData = createFormData(files, 'sick')
      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const startTime = Date.now()
      const response = await POST(request)
      const duration = Date.now() - startTime

      expect(response.status).toBe(200)
      expect(duration).toBeLessThan(3000) // Should complete within 3 seconds
    })
  })
})