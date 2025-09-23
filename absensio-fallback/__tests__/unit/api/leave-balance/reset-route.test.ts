import { POST, GET } from '@/app/api/leave-balance/reset/route'
import { NextRequest } from 'next/server'

// Mock Supabase
const mockSupabase = {
  auth: {
    getUser: jest.fn()
  },
  from: jest.fn(() => ({
    select: jest.fn(() => ({
      eq: jest.fn(() => ({
        single: jest.fn()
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

describe('/api/leave-balance/reset', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('POST', () => {
    test('should reset leave balance successfully for admin', async () => {
      // Mock authenticated admin user
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      // Mock admin profile
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { role: 'admin' },
              error: null
            }))
          }))
        }))
      })

      // Mock successful RPC call
      mockSupabase.rpc.mockResolvedValue({
        data: { reset_count: 1 },
        error: null
      })

      const request = new NextRequest('http://localhost/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({
          userId: 'user-123',
          carryForwardDays: 5
        })
      })

      const response = await POST(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData.success).toBe(true)
      expect(responseData.message).toBe('User balance reset successfully')
      expect(mockSupabase.rpc).toHaveBeenCalledWith('reset_yearly_leave_balance', {
        p_user_id: 'user-123',
        p_carry_forward_days: 5,
        p_reset_by: 'admin-user-id'
      })
    })

    test('should reset all user balances when no userId provided', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { role: 'admin' },
              error: null
            }))
          }))
        }))
      })

      mockSupabase.rpc.mockResolvedValue({
        data: { reset_count: 25 },
        error: null
      })

      const request = new NextRequest('http://localhost/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({
          carryForwardDays: 0
        })
      })

      const response = await POST(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData.message).toBe('All user balances reset successfully')
      expect(mockSupabase.rpc).toHaveBeenCalledWith('reset_yearly_leave_balance', {
        p_user_id: null,
        p_carry_forward_days: 0,
        p_reset_by: 'admin-user-id'
      })
    })

    test('should return 401 for unauthenticated user', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Unauthorized' }
      })

      const request = new NextRequest('http://localhost/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({ userId: 'user-123' })
      })

      const response = await POST(request)
      expect(response.status).toBe(401)

      const responseData = await response.json()
      expect(responseData.error).toBe('Unauthorized')
    })

    test('should return 403 for non-admin user', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'regular-user-id' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { role: 'employee' },
              error: null
            }))
          }))
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({ userId: 'user-123' })
      })

      const response = await POST(request)
      expect(response.status).toBe(403)

      const responseData = await response.json()
      expect(responseData.error).toBe('Only admins can reset leave balances')
    })

    test('should handle RPC function errors', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { role: 'admin' },
              error: null
            }))
          }))
        }))
      })

      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { message: 'Database function error' }
      })

      const request = new NextRequest('http://localhost/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({ userId: 'user-123' })
      })

      const response = await POST(request)
      expect(response.status).toBe(500)

      const responseData = await response.json()
      expect(responseData.error).toBe('Failed to reset leave balance')
      expect(console.error).toHaveBeenCalledWith('Reset error:', { message: 'Database function error' })
    })

    test('should handle malformed JSON request', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      // Create request with malformed JSON
      const request = new NextRequest('http://localhost/api/leave-balance/reset', {
        method: 'POST',
        body: 'invalid json'
      })

      const response = await POST(request)
      expect(response.status).toBe(500)

      const responseData = await response.json()
      expect(responseData.error).toBe('Internal server error')
    })

    test('should handle default carryForwardDays when not provided', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { role: 'admin' },
              error: null
            }))
          }))
        }))
      })

      mockSupabase.rpc.mockResolvedValue({
        data: { reset_count: 1 },
        error: null
      })

      const request = new NextRequest('http://localhost/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({
          userId: 'user-123'
          // carryForwardDays not provided
        })
      })

      const response = await POST(request)
      expect(response.status).toBe(200)

      expect(mockSupabase.rpc).toHaveBeenCalledWith('reset_yearly_leave_balance', {
        p_user_id: 'user-123',
        p_carry_forward_days: 0, // Should default to 0
        p_reset_by: 'admin-user-id'
      })
    })

    test('should handle unexpected errors', async () => {
      mockSupabase.auth.getUser.mockRejectedValue(new Error('Database connection failed'))

      const request = new NextRequest('http://localhost/api/leave-balance/reset', {
        method: 'POST',
        body: JSON.stringify({ userId: 'user-123' })
      })

      const response = await POST(request)
      expect(response.status).toBe(500)

      const responseData = await response.json()
      expect(responseData.error).toBe('Internal server error')
      expect(console.error).toHaveBeenCalledWith('Reset balance error:', expect.any(Error))
    })
  })

  describe('GET', () => {
    test('should return user balance information', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: {
                current_year: 2024,
                annual_leave_days: 25,
                carry_forward_days: 3,
                used_leave_days: 10
              },
              error: null
            }))
          }))
        }))
      })

      mockSupabase.rpc.mockResolvedValue({
        data: 12,
        error: null
      })

      // Mock current year to be 2025 to trigger needsReset
      const originalDate = Date
      global.Date = class extends Date {
        getFullYear() {
          return 2025
        }
      } as any

      const request = new NextRequest('http://localhost/api/leave-balance/reset?check=true', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData).toEqual({
        currentYear: 2025,
        userYear: 2024,
        needsReset: true,
        balance: {
          annual: 25,
          carryForward: 3,
          used: 12,
          remaining: 16 // 25 + 3 - 12
        }
      })

      expect(mockSupabase.rpc).toHaveBeenCalledWith('calculate_used_leave_days', {
        p_user_id: 'user-123',
        p_year: 2025
      })

      // Restore original Date
      global.Date = originalDate
    })

    test('should show no reset needed when years match', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: {
                current_year: 2025,
                annual_leave_days: 25,
                carry_forward_days: 0,
                used_leave_days: 8
              },
              error: null
            }))
          }))
        }))
      })

      mockSupabase.rpc.mockResolvedValue({
        data: 8,
        error: null
      })

      const originalDate = Date
      global.Date = class extends Date {
        getFullYear() {
          return 2025
        }
      } as any

      const request = new NextRequest('http://localhost/api/leave-balance/reset?check=true', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData.needsReset).toBe(false)
      expect(responseData.currentYear).toBe(2025)
      expect(responseData.userYear).toBe(2025)

      global.Date = originalDate
    })

    test('should handle missing profile data gracefully', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: null,
              error: null
            }))
          }))
        }))
      })

      mockSupabase.rpc.mockResolvedValue({
        data: 0,
        error: null
      })

      const originalDate = Date
      global.Date = class extends Date {
        getFullYear() {
          return 2025
        }
      } as any

      const request = new NextRequest('http://localhost/api/leave-balance/reset?check=true', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData).toEqual({
        currentYear: 2025,
        userYear: 2025,
        needsReset: false, // null < 2025 is false
        balance: {
          annual: 0,
          carryForward: 0,
          used: 0,
          remaining: 0
        }
      })

      global.Date = originalDate
    })

    test('should return 401 for unauthenticated GET request', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Unauthorized' }
      })

      const request = new NextRequest('http://localhost/api/leave-balance/reset?check=true', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(401)

      const responseData = await response.json()
      expect(responseData.error).toBe('Unauthorized')
    })

    test('should handle RPC calculation errors gracefully', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: {
                current_year: 2024,
                annual_leave_days: 25,
                carry_forward_days: 0,
                used_leave_days: 10
              },
              error: null
            }))
          }))
        }))
      })

      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { message: 'Calculation error' }
      })

      const request = new NextRequest('http://localhost/api/leave-balance/reset?check=true', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData.balance.used).toBe(0) // Should default to 0 when RPC fails
      expect(responseData.balance.remaining).toBe(25) // 25 + 0 - 0
    })

    test('should handle unexpected GET errors', async () => {
      mockSupabase.auth.getUser.mockRejectedValue(new Error('Database connection failed'))

      const request = new NextRequest('http://localhost/api/leave-balance/reset?check=true', {
        method: 'GET'
      })

      const response = await GET(request)
      expect(response.status).toBe(500)

      const responseData = await response.json()
      expect(responseData.error).toBe('Internal server error')
      expect(console.error).toHaveBeenCalledWith('Check balance error:', expect.any(Error))
    })
  })
})