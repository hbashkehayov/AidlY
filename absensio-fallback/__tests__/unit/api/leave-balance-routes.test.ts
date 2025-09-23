/**
 * Tests for Leave Balance API Routes
 */

// Mock NextRequest before importing routes
global.Request = jest.fn() as any
global.Response = jest.fn() as any
global.Headers = jest.fn() as any

jest.mock('next/server', () => ({
  NextRequest: jest.fn((url, init) => ({
    url,
    method: init?.method || 'GET',
    headers: new Map(),
    json: async () => JSON.parse(init?.body || '{}')
  })),
  NextResponse: {
    json: (data: any, init?: any) => ({
      status: init?.status || 200,
      json: async () => data,
      ...init
    })
  }
}))

// Mock Supabase
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve({
    auth: {
      getUser: jest.fn(() => Promise.resolve({
        data: { user: { id: 'user-123', email: 'test@example.com' } },
        error: null
      }))
    },
    from: jest.fn((table: string) => ({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn(() => Promise.resolve({
        data: {
          id: 'user-123',
          annual_leave_days: 21,
          current_year: 2023,
          used_leave_days: 5
        },
        error: null
      })),
      update: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      lte: jest.fn().mockReturnThis(),
      in: jest.fn(() => Promise.resolve({
        data: [
          { type: 'paid', working_days: 3, status: 'approved' },
          { type: 'paid', working_days: 2, status: 'approved' }
        ],
        error: null
      }))
    }))
  }))
}))

describe('Leave Balance API Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('GET /api/leave-balance/check-yearly-reset', () => {
    test('should check if yearly reset is needed', async () => {
      const response = await checkReset()
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('needsReset')
      expect(data).toHaveProperty('currentYear')
      expect(data).toHaveProperty('profileYear')
    })

    test('should return needsReset true when years differ', async () => {
      const mockDate = new Date(2024, 0, 15)
      jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any)

      const response = await checkReset()
      const data = await response.json()

      expect(data.needsReset).toBe(true)
      expect(data.currentYear).toBe(2024)
      expect(data.profileYear).toBe(2023)

      jest.restoreAllMocks()
    })

    test('should handle user not found', async () => {
      const { createClient } = require('@/lib/supabase/server')
      createClient.mockResolvedValueOnce({
        auth: {
          getUser: jest.fn(() => Promise.resolve({
            data: { user: null },
            error: new Error('User not found')
          }))
        }
      })

      const response = await checkReset()
      expect(response.status).toBe(401)
    })
  })

  describe('GET /api/leave-balance/reset', () => {
    test('should get current leave balance', async () => {
      const response = await getReset()
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('balance')
      expect(data.balance).toHaveProperty('annual')
      expect(data.balance).toHaveProperty('used')
      expect(data.balance).toHaveProperty('remaining')
    })

    test('should calculate remaining days correctly', async () => {
      const response = await getReset()
      const data = await response.json()

      expect(data.balance.annual).toBe(21)
      expect(data.balance.used).toBe(5)
      expect(data.balance.remaining).toBe(16)
    })

    test('should include needsReset flag', async () => {
      const response = await getReset()
      const data = await response.json()

      expect(data).toHaveProperty('needsReset')
      expect(data).toHaveProperty('currentYear')
    })
  })

  describe('POST /api/leave-balance/reset', () => {
    test('should reset leave balance for new year', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({
          userId: 'user-123',
          carryForwardDays: 5
        })
      })

      const response = await postReset(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('success', true)
      expect(data).toHaveProperty('message')
    })

    test('should handle carry forward days', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({
          userId: 'user-123',
          carryForwardDays: 10
        })
      })

      const response = await postReset(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.carryForwardDays).toBe(10)
    })

    test('should validate maximum carry forward days', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({
          userId: 'user-123',
          carryForwardDays: 100 // Too many
        })
      })

      const response = await postReset(request)
      const data = await response.json()

      // Should cap at maximum allowed (e.g., 10 days)
      expect(data.carryForwardDays).toBeLessThanOrEqual(10)
    })

    test('should require userId', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({
          carryForwardDays: 5
        })
      })

      const response = await postReset(request)
      expect(response.status).toBe(400)
    })
  })
})