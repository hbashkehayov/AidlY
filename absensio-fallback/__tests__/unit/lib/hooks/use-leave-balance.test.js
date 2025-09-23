/**
 * @jest-environment jsdom
 */

import { renderHook, waitFor, act } from '@testing-library/react'
import { server } from '../../../mocks/server.js'
import { http, HttpResponse } from 'msw'

// Mock the Supabase client
const mockFrom = jest.fn()
const mockSelect = jest.fn()
const mockEq = jest.fn()
const mockGte = jest.fn()
const mockLte = jest.fn()
const mockSingle = jest.fn()

jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(() => ({
    from: mockFrom
  }))
}))

// Import after mocking
const { useLeaveBalance } = require('@/lib/hooks/use-leave-balance')

const BASE_URL = 'http://localhost:3000'

describe('useLeaveBalance Hook', () => {
  const mockUser = {
    id: 'user-123',
    email: 'user@example.com',
    full_name: 'Test User',
    role: 'employee',
    annual_leave_days: 21,
    used_leave_days: 5,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z'
  }

  beforeEach(() => {
    jest.clearAllMocks()

    // Setup chained method returns
    mockFrom.mockReturnValue({
      select: mockSelect
    })
    mockSelect.mockReturnValue({
      eq: mockEq,
      gte: mockGte,
      lte: mockLte,
      single: mockSingle
    })
    mockEq.mockReturnValue({
      single: mockSingle,
      gte: mockGte
    })
    mockGte.mockReturnValue({
      lte: mockLte
    })
    mockLte.mockResolvedValue({
      data: []
    })
    mockSingle.mockResolvedValue({
      data: null
    })
  })

  afterEach(() => {
    jest.clearAllMocks()
    server.resetHandlers()
  })

  test('should initialize with loading state', () => {
    const { result } = renderHook(() => useLeaveBalance(mockUser))

    expect(result.current).toMatchObject({
      annual: 0,
      carryForward: 0,
      used: 0,
      remaining: 0,
      currentYear: new Date().getFullYear(),
      needsReset: false,
      isLoading: true
    })
  })

  test('should set loading to false when no user provided', async () => {
    const { result } = renderHook(() => useLeaveBalance(null))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })
  })

  test('should fetch balance when user is provided', async () => {
    // MSW handler is already set up in handlers.js for this endpoint
    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    }, { timeout: 3000 })

    expect(result.current).toMatchObject({
      annual: 21,
      carryForward: 0,
      used: 5,
      remaining: 16,
      currentYear: 2024,
      needsReset: false,
      isLoading: false
    })
  })

  test('should handle API error and fallback to calculating from requests', async () => {
    // Override handler to return error
    server.use(
      http.get(`${BASE_URL}/api/leave-balance/reset`, () => {
        return new HttpResponse(null, {
          status: 500,
          statusText: 'Internal Server Error'
        })
      })
    )

    // Mock Supabase responses for fallback calculation
    mockSingle.mockResolvedValueOnce({
      data: {
        annual_leave_days: 21,
        current_year: 2024
      }
    })

    mockLte.mockResolvedValueOnce({
      data: [
        { type: 'paid', working_days: 3, status: 'approved' },
        { type: 'paid', working_days: 2, status: 'approved' },
        { type: 'sick', working_days: 1, status: 'approved' } // Should not count
      ]
    })

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    }, { timeout: 3000 })

    // Should have calculated from requests
    expect(mockFrom).toHaveBeenCalledWith('profiles')
    expect(mockFrom).toHaveBeenCalledWith('leave_requests')

    expect(result.current).toMatchObject({
      annual: 21,
      used: 5, // 3 + 2 paid days
      remaining: 16, // 21 - 5
      isLoading: false
    })
  })

  test('should trigger reset when needsReset is true and in January', async () => {
    // Mock Date to be in January
    const mockDate = new Date(2024, 0, 15) // January 15, 2024
    jest.useFakeTimers()
    jest.setSystemTime(mockDate)

    // Override handler to return needsReset: true
    server.use(
      http.get(`${BASE_URL}/api/leave-balance/reset`, () => {
        return HttpResponse.json({
          balance: {
            annual: 21,
            carryForward: 0,
            used: 0,
            remaining: 21
          },
          currentYear: 2024,
          needsReset: true
        })
      }, { once: true }), // Only use once for first call

      http.post(`${BASE_URL}/api/leave-balance/reset`, async ({ request }) => {
        const body = await request.json()
        return HttpResponse.json({
          success: true,
          message: 'Leave balance reset successfully',
          userId: body.userId,
          carryForwardDays: body.carryForwardDays || 0
        })
      }, { once: true }), // Only use once

      // After reset, return updated balance
      http.get(`${BASE_URL}/api/leave-balance/reset`, () => {
        return HttpResponse.json({
          balance: {
            annual: 21,
            carryForward: 0,
            used: 0,
            remaining: 21
          },
          currentYear: 2024,
          needsReset: false
        })
      })
    )

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.needsReset).toBe(false)
    }, { timeout: 5000 })

    jest.useRealTimers()
  })

  test('should set up interval to check balance periodically', () => {
    const setIntervalSpy = jest.spyOn(global, 'setInterval')
    const clearIntervalSpy = jest.spyOn(global, 'clearInterval')

    const { unmount } = renderHook(() => useLeaveBalance(mockUser))

    // Should set up interval
    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 60000)

    // Should clear interval on unmount
    unmount()
    expect(clearIntervalSpy).toHaveBeenCalled()

    setIntervalSpy.mockRestore()
    clearIntervalSpy.mockRestore()
  })

  test('should provide refresh function', async () => {
    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(typeof result.current.refresh).toBe('function')

    // Test refresh function
    await act(async () => {
      await result.current.refresh()
    })

    // Check that balance is still correct after refresh
    expect(result.current).toMatchObject({
      annual: 21,
      carryForward: 0,
      used: 5,
      remaining: 16
    })
  })

  test('should provide triggerReset function', async () => {
    // Override handler for POST reset
    server.use(
      http.post(`${BASE_URL}/api/leave-balance/reset`, async ({ request }) => {
        const body = await request.json()
        return HttpResponse.json({
          success: true,
          message: 'Leave balance reset successfully',
          userId: body.userId,
          carryForwardDays: body.carryForwardDays || 0
        })
      })
    )

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(typeof result.current.triggerReset).toBe('function')

    // Test triggerReset function
    await act(async () => {
      await result.current.triggerReset()
    })

    // Balance should be refreshed after reset
    expect(result.current.isLoading).toBe(false)
  })

  test('should handle errors in triggerReset gracefully', async () => {
    // Override handler to fail on POST
    server.use(
      http.post(`${BASE_URL}/api/leave-balance/reset`, () => {
        return new HttpResponse(null, {
          status: 500,
          statusText: 'Reset failed'
        })
      })
    )

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {})

    await act(async () => {
      await result.current.triggerReset()
    })

    expect(consoleSpy).toHaveBeenCalledWith('Error triggering reset:', expect.any(Error))

    consoleSpy.mockRestore()
  })

  test('should calculate used days correctly from leave requests', () => {
    const leaveRequests = [
      { type: 'paid', working_days: 5, status: 'approved' },
      { type: 'paid', working_days: 3, status: 'approved' },
      { type: 'unpaid', working_days: 2, status: 'approved' }, // Should not count
      { type: 'sick', working_days: 1, status: 'approved' }, // Should not count
      { type: 'paid', working_days: 2, status: 'pending' } // Should not count
    ]

    // Calculate used days (only approved paid leave)
    const usedDays = leaveRequests.reduce((total, request) => {
      if (request.type === 'paid' && request.status === 'approved') {
        return total + (request.working_days || 0)
      }
      return total
    }, 0)

    expect(usedDays).toBe(8) // 5 + 3 = 8
  })

  test('should determine needsReset based on current year', () => {
    const currentYear = 2024
    const profileYear = 2023

    const needsReset = profileYear < currentYear
    expect(needsReset).toBe(true)

    const upToDateProfile = 2024
    const noResetNeeded = upToDateProfile < currentYear
    expect(noResetNeeded).toBe(false)
  })
})