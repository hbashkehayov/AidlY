/**
 * @jest-environment node
 */

// Mock the Supabase client modules before importing the auth module
jest.mock('../../../src/lib/supabase/client', () => ({
  createClient: jest.fn()
}))

jest.mock('../../../src/lib/supabase/server', () => ({
  createClient: jest.fn()
}))

const { createClient: createBrowserClient } = require('../../../src/lib/supabase/client')
const { createClient: createServerClient } = require('../../../src/lib/supabase/server')

// Now import the auth module after mocks are set up
const {
  getCurrentUser,
  signIn,
  signOut,
  signUp,
  hasRole,
  hasAnyRole,
  canApproveLeave,
  canViewReports,
  canManageUsers
} = require('../../../src/lib/auth')

describe('Auth Module - Actual Implementation', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('getCurrentUser', () => {
    test('should return user profile when authenticated', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com'
      }

      const mockProfile = {
        id: 'user-123',
        email: 'test@example.com',
        full_name: 'Test User',
        role: 'employee',
        team_id: 'team-123',
        department: 'Engineering',
        annual_leave_days: 21,
        used_leave_days: 5,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z'
      }

      const mockSupabase = {
        auth: {
          getUser: jest.fn().mockResolvedValue({
            data: { user: mockUser },
            error: null
          })
        },
        from: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: mockProfile,
                error: null
              })
            })
          })
        })
      }

      createServerClient.mockResolvedValue(mockSupabase)

      const result = await getCurrentUser()

      expect(result).toEqual(mockProfile)
      expect(mockSupabase.auth.getUser).toHaveBeenCalled()
      expect(mockSupabase.from).toHaveBeenCalledWith('profiles')
    })

    test('should return null when not authenticated', async () => {
      const mockSupabase = {
        auth: {
          getUser: jest.fn().mockResolvedValue({
            data: { user: null },
            error: { message: 'Not authenticated' }
          })
        }
      }

      createServerClient.mockResolvedValue(mockSupabase)

      const result = await getCurrentUser()
      expect(result).toBeNull()
    })

    test('should return null when profile fetch fails', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com'
      }

      const mockSupabase = {
        auth: {
          getUser: jest.fn().mockResolvedValue({
            data: { user: mockUser },
            error: null
          })
        },
        from: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: null,
                error: { message: 'Profile not found' }
              })
            })
          })
        })
      }

      createServerClient.mockResolvedValue(mockSupabase)

      const result = await getCurrentUser()
      expect(result).toBeNull()
    })

    test('should handle errors gracefully', async () => {
      createServerClient.mockRejectedValue(new Error('Connection failed'))

      const result = await getCurrentUser()
      expect(result).toBeNull()
    })
  })

  describe('signIn', () => {
    test('should sign in user successfully', async () => {
      const mockResponse = {
        data: {
          user: { id: 'user-123', email: 'test@example.com' },
          session: { access_token: 'token-123' }
        },
        error: null
      }

      const mockSupabase = {
        auth: {
          signInWithPassword: jest.fn().mockResolvedValue(mockResponse)
        }
      }

      createBrowserClient.mockReturnValue(mockSupabase)

      const result = await signIn('test@example.com', 'password123')

      expect(result).toEqual(mockResponse)
      expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123'
      })
    })

    test('should return error for invalid credentials', async () => {
      const mockResponse = {
        data: null,
        error: { message: 'Invalid login credentials' }
      }

      const mockSupabase = {
        auth: {
          signInWithPassword: jest.fn().mockResolvedValue(mockResponse)
        }
      }

      createBrowserClient.mockReturnValue(mockSupabase)

      const result = await signIn('test@example.com', 'wrongpassword')

      expect(result.error).toBeTruthy()
      expect(result.data).toBeNull()
    })
  })

  describe('signOut', () => {
    test('should sign out user successfully', async () => {
      const mockSupabase = {
        auth: {
          signOut: jest.fn().mockResolvedValue({ error: null })
        }
      }

      createBrowserClient.mockReturnValue(mockSupabase)

      const result = await signOut()

      expect(result.error).toBeNull()
      expect(mockSupabase.auth.signOut).toHaveBeenCalled()
    })

    test('should handle sign out errors', async () => {
      const mockSupabase = {
        auth: {
          signOut: jest.fn().mockResolvedValue({
            error: { message: 'Sign out failed' }
          })
        }
      }

      createBrowserClient.mockReturnValue(mockSupabase)

      const result = await signOut()
      expect(result.error).toBeTruthy()
    })
  })

  describe('signUp', () => {
    test('should sign up new user with metadata', async () => {
      const mockResponse = {
        data: {
          user: { id: 'user-123', email: 'new@example.com' },
          session: null
        },
        error: null
      }

      const mockSupabase = {
        auth: {
          signUp: jest.fn().mockResolvedValue(mockResponse)
        }
      }

      createBrowserClient.mockReturnValue(mockSupabase)

      const result = await signUp('new@example.com', 'password123', 'New User')

      expect(result).toEqual(mockResponse)
      expect(mockSupabase.auth.signUp).toHaveBeenCalledWith({
        email: 'new@example.com',
        password: 'password123',
        options: {
          data: {
            full_name: 'New User'
          }
        }
      })
    })

    test('should handle signup errors', async () => {
      const mockResponse = {
        data: null,
        error: { message: 'User already registered' }
      }

      const mockSupabase = {
        auth: {
          signUp: jest.fn().mockResolvedValue(mockResponse)
        }
      }

      createBrowserClient.mockReturnValue(mockSupabase)

      const result = await signUp('existing@example.com', 'password123', 'User')

      expect(result.error).toBeTruthy()
      expect(result.data).toBeNull()
    })
  })

  describe('Role Checking Functions', () => {
    const mockEmployee = {
      id: 'emp-123',
      email: 'employee@test.com',
      role: 'employee',
      full_name: 'Employee User'
    }

    const mockTeamLead = {
      id: 'lead-123',
      email: 'lead@test.com',
      role: 'team_lead',
      full_name: 'Team Lead User'
    }

    const mockTeamLeader = {
      id: 'leader-123',
      email: 'leader@test.com',
      role: 'team_leader',
      full_name: 'Team Leader User'
    }

    const mockAdmin = {
      id: 'admin-123',
      email: 'admin@test.com',
      role: 'admin',
      full_name: 'Admin User'
    }

    const mockAccountant = {
      id: 'acc-123',
      email: 'accountant@test.com',
      role: 'accountant',
      full_name: 'Accountant User'
    }

    describe('hasRole', () => {
      test('should return true when user has specified role', () => {
        expect(hasRole(mockEmployee, 'employee')).toBe(true)
        expect(hasRole(mockTeamLead, 'team_lead')).toBe(true)
        expect(hasRole(mockAdmin, 'admin')).toBe(true)
        expect(hasRole(mockAccountant, 'accountant')).toBe(true)
      })

      test('should return false when user does not have specified role', () => {
        expect(hasRole(mockEmployee, 'admin')).toBe(false)
        expect(hasRole(mockTeamLead, 'employee')).toBe(false)
        expect(hasRole(mockAccountant, 'team_lead')).toBe(false)
      })

      test('should return false when user is null', () => {
        expect(hasRole(null, 'admin')).toBe(false)
        expect(hasRole(null, 'employee')).toBe(false)
      })

      test('should return false when user is undefined', () => {
        expect(hasRole(undefined, 'admin')).toBe(false)
      })
    })

    describe('hasAnyRole', () => {
      test('should return true when user has any of specified roles', () => {
        expect(hasAnyRole(mockEmployee, ['employee', 'admin'])).toBe(true)
        expect(hasAnyRole(mockTeamLead, ['team_lead', 'team_leader'])).toBe(true)
        expect(hasAnyRole(mockAdmin, ['employee', 'team_lead', 'admin'])).toBe(true)
      })

      test('should return false when user has none of specified roles', () => {
        expect(hasAnyRole(mockEmployee, ['admin', 'team_lead'])).toBe(false)
        expect(hasAnyRole(mockTeamLead, ['admin', 'accountant'])).toBe(false)
      })

      test('should return false when user is null', () => {
        expect(hasAnyRole(null, ['admin', 'employee'])).toBe(false)
      })

      test('should handle empty role array', () => {
        expect(hasAnyRole(mockEmployee, [])).toBe(false)
      })
    })

    describe('canApproveLeave', () => {
      test('should return true for team_lead', () => {
        expect(canApproveLeave(mockTeamLead)).toBe(true)
      })

      test('should return true for team_leader (alternative naming)', () => {
        expect(canApproveLeave(mockTeamLeader)).toBe(true)
      })

      test('should return true for admin', () => {
        expect(canApproveLeave(mockAdmin)).toBe(true)
      })

      test('should return false for employee', () => {
        expect(canApproveLeave(mockEmployee)).toBe(false)
      })

      test('should return false for accountant', () => {
        expect(canApproveLeave(mockAccountant)).toBe(false)
      })

      test('should return false for null user', () => {
        expect(canApproveLeave(null)).toBe(false)
      })
    })

    describe('canViewReports', () => {
      test('should return true for accountant', () => {
        expect(canViewReports(mockAccountant)).toBe(true)
      })

      test('should return true for admin', () => {
        expect(canViewReports(mockAdmin)).toBe(true)
      })

      test('should return false for employee', () => {
        expect(canViewReports(mockEmployee)).toBe(false)
      })

      test('should return false for team lead', () => {
        expect(canViewReports(mockTeamLead)).toBe(false)
      })

      test('should return false for null user', () => {
        expect(canViewReports(null)).toBe(false)
      })
    })

    describe('canManageUsers', () => {
      test('should return true only for admin', () => {
        expect(canManageUsers(mockAdmin)).toBe(true)
      })

      test('should return false for all other roles', () => {
        expect(canManageUsers(mockEmployee)).toBe(false)
        expect(canManageUsers(mockTeamLead)).toBe(false)
        expect(canManageUsers(mockAccountant)).toBe(false)
      })

      test('should return false for null user', () => {
        expect(canManageUsers(null)).toBe(false)
      })
    })
  })
})