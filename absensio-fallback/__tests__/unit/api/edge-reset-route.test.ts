/**
 * Comprehensive Tests for Edge Reset API Route
 * Tests the API route at src/app/api/leave-balance/edge-reset/route.ts
 */

import { NextRequest } from 'next/server'

// Mock global fetch
global.fetch = jest.fn()

// Mock environment variables
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'

// Mock Supabase client
const mockSupabaseClient = {
  auth: {
    getUser: jest.fn(() => Promise.resolve({
      data: { user: { id: 'user-123', email: 'test@example.com' } },
      error: null
    }))
  },
  from: jest.fn(() => ({
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn(() => Promise.resolve({
      data: { id: 'user-123', role: 'admin' },
      error: null
    }))
  }))
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve(mockSupabaseClient))
}))

// Import route handlers
import { GET, POST } from '@/app/api/leave-balance/edge-reset/route'

describe('Edge Reset API Route', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('GET /api/leave-balance/edge-reset', () => {
    test('should call edge function and return status', async () => {
      const mockEdgeResponse = {
        ok: true,
        status: 200,
        json: jest.fn(() => Promise.resolve({
          currentYear: 2024,
          totalUsers: 15,
          usersNeedingReset: 8,
          resetCompleted: 7,
          users: [
            { id: 'user1', email: 'user1@test.com', name: 'User One', currentBalance: 16 }
          ]
        }))
      }

      ;(global.fetch as jest.Mock).mockResolvedValue(mockEdgeResponse)

      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset', {
        method: 'GET'
      })

      const response = await GET(request)
      const data = await response.json()

      expect(global.fetch).toHaveBeenCalledWith(
        'https://test.supabase.co/functions/v1/yearly-leave-reset?action=check',
        {
          method: 'GET',
          headers: {
            'Authorization': 'Bearer test-anon-key',
            'Content-Type': 'application/json',
          },
        }
      )

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('currentYear')
      expect(data).toHaveProperty('totalUsers')
      expect(data).toHaveProperty('usersNeedingReset')
    })

    test('should handle edge function error', async () => {
      const mockEdgeResponse = {
        ok: false,
        status: 500,
        json: jest.fn(() => Promise.resolve({
          error: 'Database connection failed'
        }))
      }

      ;(global.fetch as jest.Mock).mockResolvedValue(mockEdgeResponse)

      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset', {
        method: 'GET'
      })

      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data).toHaveProperty('error')
      expect(data.error).toBe('Database connection failed')
    })

    test('should handle network error', async () => {
      ;(global.fetch as jest.Mock).mockRejectedValue(new Error('Network error'))

      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset', {
        method: 'GET'
      })

      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data.error).toBe('Failed to check yearly reset status')
      expect(data.details).toBe('Network error')
    })
  })

  describe('POST /api/leave-balance/edge-reset', () => {
    test('should reset leave balance for admin user', async () => {
      const mockEdgeResponse = {
        ok: true,
        status: 200,
        json: jest.fn(() => Promise.resolve({
          success: true,
          currentYear: 2024,
          resetCount: 5,
          totalProcessed: 5,
          message: 'Successfully reset 5 user(s) for year 2024'
        }))
      }

      ;(global.fetch as jest.Mock).mockResolvedValue(mockEdgeResponse)

      const requestBody = {
        userId: 'user-456',
        carryForwardDays: 10,
        forceReset: false
      }

      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'content-type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('success', true)
      expect(data).toHaveProperty('resetCount')
      expect(data.message).toContain('Successfully reset')

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('action=reset'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Authorization': expect.stringContaining('Bearer'),
            'Content-Type': 'application/json'
          }),
          body: expect.stringContaining('user-456')
        })
      )
    })

    test('should reject unauthorized users', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValueOnce({
        data: { user: null },
        error: new Error('Not authenticated')
      })

      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset', {
        method: 'POST',
        body: JSON.stringify({}),
        headers: { 'content-type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data).toHaveProperty('error', 'Unauthorized')
    })

    test('should use service role key for reset operations', async () => {
      ;(global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn(() => Promise.resolve({ success: true }))
      })

      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset', {
        method: 'POST',
        body: JSON.stringify({ carryForwardDays: 5 }),
        headers: { 'content-type': 'application/json' }
      })

      await POST(request)

      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-service-key'
          })
        })
      )
    })
  })
})