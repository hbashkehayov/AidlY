// @ts-nocheck
/* eslint-disable */
import { describe, it, expect, jest, beforeEach } from '@jest/globals'
import { NextRequest } from 'next/server'
import { GET, POST } from '@/app/api/leave-requests/route'
import { 
  createMockSupabaseClient, 
  mockUser, 
  mockProfile, 
  mockLeaveRequest,
  mockSuccessResponse,
  mockErrorResponse,
  resetMocks 
} from '../utils/supabase-mock'

// Mock dependencies
jest.mock('@/lib/supabase/server-typed', () => ({
  createClient: jest.fn()
}))

jest.mock('@/lib/auth/auth-utils', () => ({
  getUser: jest.fn()
}))

// Import the mocked modules
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

// Cast as Jest mocks
const mockCreateClient = createClient as jest.MockedFunction<typeof createClient>
const mockGetUser = getUser as jest.MockedFunction<typeof getUser>

describe('/api/leave-requests', () => {
  let mocks: ReturnType<typeof createMockSupabaseClient>
  
  beforeEach(() => {
    mocks = createMockSupabaseClient()
    mockCreateClient.mockResolvedValue(mocks.mockClient)
    resetMocks(mocks)
  })

  describe('GET /api/leave-requests', () => {
    it('should return leave requests for authenticated user', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)
      mocks.mockQuery.single.mockResolvedValue(mockSuccessResponse([mockLeaveRequest]))

      // Create request
      const url = new URL('http://localhost:3000/api/leave-requests')
      const request = new NextRequest(url)

      // Execute
      const response = await GET(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(200)
      expect(data.data).toEqual([mockLeaveRequest])
      expect(mocks.mockClient.from).toHaveBeenCalledWith('leave_requests')
    })

    it('should return 401 for unauthenticated user', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(null)

      // Create request
      const url = new URL('http://localhost:3000/api/leave-requests')
      const request = new NextRequest(url)

      // Execute
      const response = await GET(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(401)
      expect(data.error).toBe('Unauthorized')
    })

    it('should filter by status when provided', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)
      mocks.mockQuery.single.mockResolvedValue(mockSuccessResponse([mockLeaveRequest]))

      // Create request with query params
      const url = new URL('http://localhost:3000/api/leave-requests?status=pending')
      const request = new NextRequest(url)

      // Execute
      const response = await GET(request)

      // Assertions
      expect(response.status).toBe(200)
      expect(mocks.mockQuery.eq).toHaveBeenCalledWith('status', 'pending')
    })

    it('should handle database errors gracefully', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)
      mocks.mockQuery.single.mockResolvedValue(mockErrorResponse('Database error'))

      // Create request
      const url = new URL('http://localhost:3000/api/leave-requests')
      const request = new NextRequest(url)

      // Execute
      const response = await GET(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(500)
      expect(data.error).toBe('Database error')
    })
  })

  describe('POST /api/leave-requests', () => {
    const validLeaveRequest = {
      type: 'paid',
      start_date: '2024-02-01',
      end_date: '2024-02-05',
      note: 'Family vacation'
    }

    it('should create leave request for authenticated user', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)
      
      // Mock profile check for leave balance
      mocks.mockQuery.single
        .mockResolvedValueOnce(mockSuccessResponse(mockProfile)) // Profile check
        .mockResolvedValueOnce(mockSuccessResponse(mockProfile)) // Team check
        .mockResolvedValueOnce(mockSuccessResponse({ max_on_leave: 3 })) // Team data
        .mockResolvedValueOnce(mockSuccessResponse(mockLeaveRequest)) // Insert result

      // Mock RPC call for team limit check
      mocks.mockClient.rpc.mockResolvedValue({ data: 1 })

      // Create request
      const request = new NextRequest('http://localhost:3000/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify(validLeaveRequest),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(201)
      expect(data.data).toEqual(mockLeaveRequest)
      expect(mocks.mockQuery.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: mockUser.id,
          type: 'paid',
          start_date: '2024-02-01',
          end_date: '2024-02-05',
          note: 'Family vacation',
          status: 'pending'
        })
      )
    })

    it('should return 401 for unauthenticated user', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(null)

      // Create request
      const request = new NextRequest('http://localhost:3000/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify(validLeaveRequest),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(401)
      expect(data.error).toBe('Unauthorized')
    })

    it('should validate required fields', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)

      // Create request with missing fields
      const request = new NextRequest('http://localhost:3000/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify({ type: 'paid' }), // Missing dates
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(400)
      expect(data.error).toContain('Missing required fields')
    })

    it('should validate date logic', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)

      // Create request with invalid date range
      const request = new NextRequest('http://localhost:3000/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify({
          ...validLeaveRequest,
          start_date: '2024-02-05',
          end_date: '2024-02-01' // End before start
        }),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(400)
      expect(data.error).toBe('End date must be after start date')
    })

    it('should prevent requests for past dates', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)

      // Create request with past dates
      const pastDate = new Date()
      pastDate.setDate(pastDate.getDate() - 1)
      
      const request = new NextRequest('http://localhost:3000/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify({
          ...validLeaveRequest,
          start_date: pastDate.toISOString().split('T')[0],
          end_date: pastDate.toISOString().split('T')[0]
        }),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(400)
      expect(data.error).toBe('Cannot request leave for past dates')
    })

    it('should check leave balance for paid leave', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)
      
      // Mock profile with insufficient leave balance
      const profileWithNoLeave = {
        ...mockProfile,
        annual_leave_days: 20,
        used_leave_days: 20 // No days left
      }
      
      mocks.mockQuery.single.mockResolvedValueOnce(mockSuccessResponse(profileWithNoLeave))

      // Create request
      const request = new NextRequest('http://localhost:3000/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify(validLeaveRequest),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(400)
      expect(data.error).toContain('Insufficient leave days')
    })

    it('should check team leave limits', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)
      
      mocks.mockQuery.single
        .mockResolvedValueOnce(mockSuccessResponse(mockProfile)) // Profile check
        .mockResolvedValueOnce(mockSuccessResponse(mockProfile)) // Team check
        .mockResolvedValueOnce(mockSuccessResponse({ max_on_leave: 2 })) // Team data

      // Mock RPC to return team at limit
      mocks.mockClient.rpc.mockResolvedValue({ data: 2 })

      // Create request
      const request = new NextRequest('http://localhost:3000/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify(validLeaveRequest),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(400)
      expect(data.error).toContain('Team leave limit exceeded')
    })
  })
})