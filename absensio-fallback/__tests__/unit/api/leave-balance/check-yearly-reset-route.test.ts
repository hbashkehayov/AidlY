import { POST, GET } from '@/app/api/leave-balance/check-yearly-reset/route'
import { NextRequest } from 'next/server'

// Mock Supabase
const mockSupabase = {
  from: jest.fn(() => ({
    select: jest.fn(() => ({
      lt: jest.fn(() => Promise.resolve({
        data: [],
        error: null
      }))
    }))
  })),
  rpc: jest.fn()
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve(mockSupabase))
}))

// Mock console methods
console.error = jest.fn()
console.log = jest.fn()

describe('/api/leave-balance/check-yearly-reset', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('POST', () => {
    test('should perform yearly reset with valid authorization', async () => {
      process.env.CRON_SECRET_KEY = 'test-secret-key'

      mockSupabase.rpc.mockResolvedValue({
        data: {
          reset_count: 15,
          year: 2025,
          message: 'Successfully reset 15 user balances'
        },
        error: null
      })

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer test-secret-key'
        }
      })

      const response = await POST(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData.success).toBe(true)
      expect(responseData.reset_count).toBe(15)
      expect(responseData.year).toBe(2025)
      expect(responseData.timestamp).toBeDefined()

      expect(mockSupabase.rpc).toHaveBeenCalledWith('check_and_perform_yearly_reset')
      expect(console.log).toHaveBeenCalledWith('Yearly reset check result:', expect.any(Object))
      expect(console.log).toHaveBeenCalledWith('Reset 15 user balances for year 2025')

      delete process.env.CRON_SECRET_KEY
    })

    test('should work without authorization when no secret key is set', async () => {
      delete process.env.CRON_SECRET_KEY

      mockSupabase.rpc.mockResolvedValue({
        data: {
          reset_count: 0,
          year: 2025,
          message: 'No users needed reset'
        },
        error: null
      })

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'POST'
      })

      const response = await POST(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData.success).toBe(true)
      expect(responseData.reset_count).toBe(0)
    })

    test('should return 401 for invalid authorization', async () => {
      process.env.CRON_SECRET_KEY = 'test-secret-key'

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer wrong-key'
        }
      })

      const response = await POST(request)
      expect(response.status).toBe(401)

      const responseData = await response.json()
      expect(responseData.error).toBe('Unauthorized')

      delete process.env.CRON_SECRET_KEY
    })

    test('should return 401 for missing authorization when secret key is set', async () => {
      process.env.CRON_SECRET_KEY = 'test-secret-key'

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'POST'
      })

      const response = await POST(request)
      expect(response.status).toBe(401)

      const responseData = await response.json()
      expect(responseData.error).toBe('Unauthorized')

      delete process.env.CRON_SECRET_KEY
    })

    test('should handle RPC function errors', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { message: 'Database function error' }
      })

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'POST'
      })

      const response = await POST(request)
      expect(response.status).toBe(500)

      const responseData = await response.json()
      expect(responseData.error).toBe('Failed to check/perform yearly reset')
      expect(responseData.details).toBe('Database function error')
      expect(console.error).toHaveBeenCalledWith('Yearly reset check error:', { message: 'Database function error' })
    })

    test('should handle no notifications when reset_count is 0', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: {
          reset_count: 0,
          year: 2025,
          message: 'No users needed reset'
        },
        error: null
      })

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'POST'
      })

      const response = await POST(request)
      expect(response.status).toBe(200)

      expect(console.log).toHaveBeenCalledWith('Yearly reset check result:', expect.any(Object))
      // Should not log the reset message when reset_count is 0
      expect(console.log).not.toHaveBeenCalledWith(expect.stringContaining('Reset 0 user balances'))
    })

    test('should handle undefined reset_count gracefully', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: {
          year: 2025,
          message: 'Operation completed'
        },
        error: null
      })

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'POST'
      })

      const response = await POST(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData.success).toBe(true)
      expect(responseData.year).toBe(2025)
    })

    test('should handle unexpected errors', async () => {
      mockSupabase.rpc.mockRejectedValue(new Error('Database connection failed'))

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'POST'
      })

      const response = await POST(request)
      expect(response.status).toBe(500)

      const responseData = await response.json()
      expect(responseData.error).toBe('Internal server error')
      expect(console.error).toHaveBeenCalledWith('Yearly reset error:', expect.any(Error))
    })

    test('should handle different authorization header formats', async () => {
      process.env.CRON_SECRET_KEY = 'test-secret-key'

      // Test with malformed header
      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'POST',
        headers: {
          'authorization': 'test-secret-key' // Missing "Bearer " prefix
        }
      })

      const response = await POST(request)
      expect(response.status).toBe(401)

      delete process.env.CRON_SECRET_KEY
    })
  })

  describe('GET', () => {
    test('should return users needing reset', async () => {
      const mockUsersNeedingReset = [
        { id: 'user-1', full_name: 'John Doe', current_year: 2023 },
        { id: 'user-2', full_name: 'Jane Smith', current_year: 2024 }
      ]

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          lt: jest.fn(() => Promise.resolve({
            data: mockUsersNeedingReset,
            error: null
          }))
        }))
      })

      // Mock current year
      const originalDate = Date
      global.Date = class extends Date {
        getFullYear() {
          return 2025
        }
      } as any

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData).toEqual({
        currentYear: 2025,
        usersNeedingReset: 2,
        users: mockUsersNeedingReset
      })

      expect(mockSupabase.from).toHaveBeenCalledWith('profiles')

      global.Date = originalDate
    })

    test('should return empty result when no users need reset', async () => {
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          lt: jest.fn(() => Promise.resolve({
            data: [],
            error: null
          }))
        }))
      })

      const originalDate = Date
      global.Date = class extends Date {
        getFullYear() {
          return 2025
        }
      } as any

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData).toEqual({
        currentYear: 2025,
        usersNeedingReset: 0,
        users: []
      })

      global.Date = originalDate
    })

    test('should handle null data from database', async () => {
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          lt: jest.fn(() => Promise.resolve({
            data: null,
            error: null
          }))
        }))
      })

      const originalDate = Date
      global.Date = class extends Date {
        getFullYear() {
          return 2025
        }
      } as any

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData).toEqual({
        currentYear: 2025,
        usersNeedingReset: 0,
        users: []
      })

      global.Date = originalDate
    })

    test('should handle database query errors', async () => {
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          lt: jest.fn(() => Promise.resolve({
            data: null,
            error: { message: 'Database query failed' }
          }))
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(500)

      const responseData = await response.json()
      expect(responseData.error).toBe('Failed to check reset status')
      expect(console.error).toHaveBeenCalledWith('Check status error:', { message: 'Database query failed' })
    })

    test('should handle unexpected GET errors', async () => {
      mockSupabase.from.mockImplementationOnce(() => {
        throw new Error('Database connection failed')
      })

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(500)

      const responseData = await response.json()
      expect(responseData.error).toBe('Internal server error')
      expect(console.error).toHaveBeenCalledWith('Status check error:', expect.any(Error))
    })

    test('should use correct year filtering logic', async () => {
      const originalDate = Date
      global.Date = class extends Date {
        getFullYear() {
          return 2025
        }
      } as any

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          lt: jest.fn((year) => {
            expect(year).toBe(2025)
            return Promise.resolve({
              data: [],
              error: null
            })
          })
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-balance/check-yearly-reset', {
        method: 'GET'
      })

      await GET(request)

      const selectChain = mockSupabase.from().select()
      expect(selectChain.lt).toHaveBeenCalledWith('current_year', 2025)

      global.Date = originalDate
    })
  })
})