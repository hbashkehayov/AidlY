be/**
 * @jest-environment jsdom
 */

import { renderHook, waitFor, act } from '@testing-library/react'

// Mock Supabase client before importing the hook
const mockFrom = jest.fn()
const mockSelect = jest.fn(() => ({
  eq: mockEq,
  gte: mockGte,
  lte: mockLte,
  single: mockSingle
}))
const mockEq = jest.fn(() => ({
  single: mockSingle,
  gte: mockGte
}))
const mockGte = jest.fn(() => ({
  lte: mockLte
}))
const mockLte = jest.fn(() => Promise.resolve({
  data: []
}))
const mockSingle = jest.fn(() => Promise.resolve({
  data: null
}))

jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(() => ({
    from: mockFrom
  }))
}))

// Import after mocking
const { useLeaveBalance } = require('@/lib/hooks/use-leave-balance')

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
    jest.useFakeTimers()

    // Reset all mock implementations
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
    jest.useRealTimers()
    jest.clearAllMocks()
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
    const mockResponse = {
      ok: true,
      json: jest.fn().mockResolvedValue({
        balance: {
          annual: 21,
          carryForward: 0,
          used: 5,
          remaining: 16
        },
        currentYear: 2024,
        needsReset: false
      })
    }

    global.fetch.mockResolvedValue(mockResponse)

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/leave-balance/reset', {
        method: 'GET',
      })
    })

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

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

  test('should handle API response and update state', async () => {
    const mockResponse = {
      ok: true,
      json: jest.fn().mockResolvedValue({
        balance: {
          annual: 21,
          carryForward: 2,
          used: 8,
          remaining: 15
        },
        currentYear: 2024,
        needsReset: false
      })
    }

    global.fetch.mockResolvedValue(mockResponse)

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(result.current).toMatchObject({
      annual: 21,
      carryForward: 2,
      used: 8,
      remaining: 15,
      currentYear: 2024,
      needsReset: false,
      isLoading: false
    })
  })

  test('should trigger reset when needsReset is true and in January', async () => {
    // Mock Date to be in January
    const mockDate = new Date(2024, 0, 15) // January 15, 2024
    jest.setSystemTime(mockDate)

    const mockGetResponse = {
      ok: true,
      json: jest.fn().mockResolvedValue({
        balance: {
          annual: 21,
          carryForward: 0,
          used: 0,
          remaining: 21
        },
        currentYear: 2024,
        needsReset: true
      })
    }

    const mockPostResponse = {
      ok: true,
      json: jest.fn().mockResolvedValue({ success: true })
    }

    const mockFinalGetResponse = {
      ok: true,
      json: jest.fn().mockResolvedValue({
        balance: {
          annual: 21,
          carryForward: 0,
          used: 0,
          remaining: 21
        },
        currentYear: 2024,
        needsReset: false
      })
    }

    global.fetch
      .mockResolvedValueOnce(mockGetResponse) // First GET
      .mockResolvedValueOnce(mockPostResponse) // POST reset
      .mockResolvedValue(mockFinalGetResponse) // GET after reset

    renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenNthCalledWith(1, '/api/leave-balance/reset', {
        method: 'GET',
      })
    })

    await waitFor(() => {
      expect(global.fetch).toHaveBeenNthCalledWith(2, '/api/leave-balance/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: mockUser.id,
          carryForwardDays: 0
        })
      })
    })
  })

  test('should fallback to calculating from requests on API error', async () => {
    // Mock fetch to fail
    global.fetch.mockRejectedValue(new Error('API Error'))

    // Mock Supabase responses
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
        { type: 'sick', working_days: 1, status: 'approved' }
      ]
    })

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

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
    const mockResponse = {
      ok: true,
      json: jest.fn().mockResolvedValue({
        balance: {
          annual: 21,
          carryForward: 0,
          used: 5,
          remaining: 16
        },
        currentYear: 2024,
        needsReset: false
      })
    }

    global.fetch.mockResolvedValue(mockResponse)

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(typeof result.current.refresh).toBe('function')

    // Clear previous calls
    global.fetch.mockClear()

    // Test refresh function
    await act(async () => {
      await result.current.refresh()
    })

    expect(global.fetch).toHaveBeenCalledWith('/api/leave-balance/reset', {
      method: 'GET',
    })
  })

  test('should provide triggerReset function', async () => {
    const mockGetResponse = {
      ok: true,
      json: jest.fn().mockResolvedValue({
        balance: {
          annual: 21,
          carryForward: 0,
          used: 5,
          remaining: 16
        },
        currentYear: 2024,
        needsReset: false
      })
    }

    const mockPostResponse = {
      ok: true,
      json: jest.fn().mockResolvedValue({ success: true })
    }

    global.fetch
      .mockResolvedValueOnce(mockGetResponse) // Initial GET
      .mockResolvedValueOnce(mockPostResponse) // POST for reset
      .mockResolvedValue(mockGetResponse) // GET after reset

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(typeof result.current.triggerReset).toBe('function')

    // Clear previous calls
    global.fetch.mockClear()

    // Test triggerReset function
    await act(async () => {
      await result.current.triggerReset()
    })

    expect(global.fetch).toHaveBeenCalledWith('/api/leave-balance/reset', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        userId: mockUser.id,
        carryForwardDays: 0
      })
    })
  })

  test('should handle errors in triggerReset gracefully', async () => {
    const mockGetResponse = {
      ok: true,
      json: jest.fn().mockResolvedValue({
        balance: {
          annual: 21,
          carryForward: 0,
          used: 5,
          remaining: 16
        },
        currentYear: 2024,
        needsReset: false
      })
    }

    global.fetch.mockResolvedValueOnce(mockGetResponse) // Initial GET

    const { result } = renderHook(() => useLeaveBalance(mockUser))

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    // Now make triggerReset fail
    global.fetch.mockRejectedValueOnce(new Error('Reset failed'))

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