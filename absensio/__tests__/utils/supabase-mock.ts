// @ts-nocheck
/* eslint-disable */
import { jest, describe, it, expect } from '@jest/globals'

// Mock user data
export const mockUser = {
  id: 'test-user-id',
  email: 'test@example.com',
  user_metadata: {},
  app_metadata: {},
  aud: 'authenticated',
  created_at: new Date().toISOString(),
}

export const mockProfile = {
  id: 'test-user-id',
  email: 'test@example.com',
  full_name: 'Test User',
  role: 'employee' as const,
  team_id: 'test-team-id',
  annual_leave_days: 25,
  used_leave_days: 5,
  metadata: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

export const mockTeam = {
  id: 'test-team-id',
  name: 'Test Team',
  description: 'Test team description',
  team_leader_id: 'test-leader-id',
  max_on_leave: 3,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

export const mockLeaveRequest = {
  id: 'test-leave-request-id',
  user_id: 'test-user-id',
  type: 'paid' as const,
  start_date: '2024-01-15',
  end_date: '2024-01-19',
  status: 'pending' as const,
  approver_id: null,
  approved_at: null,
  note: 'Test leave request',
  rejection_reason: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

// Mock Supabase client
export const createMockSupabaseClient = () => {
  const mockFrom = jest.fn()
  const mockAuth = {
    getUser: jest.fn(),
    signInWithPassword: jest.fn(),
    signUp: jest.fn(),
    signOut: jest.fn(),
    resetPasswordForEmail: jest.fn(),
  }

  const mockQuery = {
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    neq: jest.fn().mockReturnThis(),
    gt: jest.fn().mockReturnThis(),
    lt: jest.fn().mockReturnThis(),
    gte: jest.fn().mockReturnThis(),
    lte: jest.fn().mockReturnThis(),
    like: jest.fn().mockReturnThis(),
    ilike: jest.fn().mockReturnThis(),
    is: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    single: jest.fn(),
    maybeSingle: jest.fn(),
  }

  mockFrom.mockReturnValue(mockQuery)

  const mockClient = {
    from: mockFrom,
    auth: mockAuth,
    rpc: jest.fn(),
    storage: {
      from: jest.fn().mockReturnValue({
        upload: jest.fn(),
        download: jest.fn(),
        remove: jest.fn(),
        list: jest.fn(),
      })
    }
  }

  return { mockClient, mockQuery, mockAuth, mockFrom }
}

// Helper function to reset all mocks
export const resetMocks = (mocks: ReturnType<typeof createMockSupabaseClient>) => {
  Object.values(mocks.mockClient).forEach(mock => {
    if (typeof mock === 'object' && mock !== null) {
      Object.values(mock).forEach(subMock => {
        if (jest.isMockFunction(subMock)) {
          subMock.mockClear()
        }
      })
    } else if (jest.isMockFunction(mock)) {
      mock.mockClear()
    }
  })
}

// Mock successful responses
export const mockSuccessResponse = (data: any) => ({
  data,
  error: null,
  status: 200,
  statusText: 'OK'
})

export const mockErrorResponse = (message: string, code?: string) => ({
  data: null,
  error: {
    message,
    code: code || 'PGRST301',
    details: null,
    hint: null
  },
  status: 400,
  statusText: 'Bad Request'
})

// Add a placeholder test to satisfy Jest
describe('Supabase Mock Utils', () => {
  it('should export mock utilities', () => {
    expect(mockUser).toBeDefined()
    expect(mockProfile).toBeDefined()
    expect(mockTeam).toBeDefined()
    expect(mockLeaveRequest).toBeDefined()
  })
})