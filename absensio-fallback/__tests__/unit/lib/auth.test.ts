import { getCurrentUser, signIn, signOut, signUp, hasRole, hasAnyRole, canApproveLeave, canViewReports, canManageUsers } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { createClient as createBrowserClient } from '@/lib/supabase/client'

// Mock the Supabase clients
jest.mock('@/lib/supabase/server')
jest.mock('@/lib/supabase/client')

describe('Authentication Functions', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('getCurrentUser', () => {
    it('should return user profile when authenticated', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
      }

      const mockProfile = {
        id: 'user-123',
        email: 'test@example.com',
        full_name: 'Test User',
        role: 'employee',
        team_id: 'team-123',
        annual_leave_days: 21,
        used_leave_days: 5,
      }

      const mockSupabase = {
        auth: {
          getUser: jest.fn().mockResolvedValue({
            data: { user: mockUser },
            error: null,
          }),
        },
        from: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: mockProfile,
                error: null,
              }),
            }),
          }),
        }),
      }

      const mockCreateClient = createClient as jest.Mock
      mockCreateClient.mockResolvedValue(mockSupabase)

      const result = await getCurrentUser()
      expect(result).toEqual(mockProfile)
      expect(mockSupabase.auth.getUser).toHaveBeenCalled()
    })

    it('should return null when user is not authenticated', async () => {
      const mockSupabase = {
        auth: {
          getUser: jest.fn().mockResolvedValue({
            data: { user: null },
            error: { message: 'Not authenticated' },
          }),
        },
      }

      const mockCreateClient = createClient as jest.Mock
      mockCreateClient.mockResolvedValue(mockSupabase)

      const result = await getCurrentUser()
      expect(result).toBeNull()
    })

    it('should return null when profile fetch fails', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
      }

      const mockSupabase = {
        auth: {
          getUser: jest.fn().mockResolvedValue({
            data: { user: mockUser },
            error: null,
          }),
        },
        from: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: null,
                error: { message: 'Profile not found' },
              }),
            }),
          }),
        }),
      }

      const mockCreateClient = createClient as jest.Mock
      mockCreateClient.mockResolvedValue(mockSupabase)

      const result = await getCurrentUser()
      expect(result).toBeNull()
    })

    it('should handle errors gracefully', async () => {
      const mockCreateClient = createClient as jest.Mock
      mockCreateClient.mockRejectedValue(new Error('Connection failed'))

      const result = await getCurrentUser()
      expect(result).toBeNull()
    })
  })

  describe('signIn', () => {
    it('should sign in user with email and password', async () => {
      const mockResponse = {
        data: {
          user: { id: 'user-123', email: 'test@example.com' },
          session: { access_token: 'token-123' },
        },
        error: null,
      }

      const mockSupabase = {
        auth: {
          signInWithPassword: jest.fn().mockResolvedValue(mockResponse),
        },
      }

      const mockCreateBrowserClient = createBrowserClient as jest.Mock
      mockCreateBrowserClient.mockReturnValue(mockSupabase)

      const result = await signIn('test@example.com', 'password123')
      expect(result).toEqual(mockResponse)
      expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      })
    })

    it('should return error for invalid credentials', async () => {
      const mockResponse = {
        data: null,
        error: { message: 'Invalid credentials' },
      }

      const mockSupabase = {
        auth: {
          signInWithPassword: jest.fn().mockResolvedValue(mockResponse),
        },
      }

      const mockCreateBrowserClient = createBrowserClient as jest.Mock
      mockCreateBrowserClient.mockReturnValue(mockSupabase)

      const result = await signIn('test@example.com', 'wrongpassword')
      expect(result.error).toBeTruthy()
      expect(result.data).toBeNull()
    })
  })

  describe('signOut', () => {
    it('should sign out user successfully', async () => {
      const mockSupabase = {
        auth: {
          signOut: jest.fn().mockResolvedValue({ error: null }),
        },
      }

      const mockCreateBrowserClient = createBrowserClient as jest.Mock
      mockCreateBrowserClient.mockReturnValue(mockSupabase)

      const result = await signOut()
      expect(result.error).toBeNull()
      expect(mockSupabase.auth.signOut).toHaveBeenCalled()
    })

    it('should handle sign out errors', async () => {
      const mockSupabase = {
        auth: {
          signOut: jest.fn().mockResolvedValue({
            error: { message: 'Sign out failed' },
          }),
        },
      }

      const mockCreateBrowserClient = createBrowserClient as jest.Mock
      mockCreateBrowserClient.mockReturnValue(mockSupabase)

      const result = await signOut()
      expect(result.error).toBeTruthy()
    })
  })

  describe('signUp', () => {
    it('should sign up new user with metadata', async () => {
      const mockResponse = {
        data: {
          user: { id: 'user-123', email: 'new@example.com' },
          session: null,
        },
        error: null,
      }

      const mockSupabase = {
        auth: {
          signUp: jest.fn().mockResolvedValue(mockResponse),
        },
      }

      const mockCreateBrowserClient = createBrowserClient as jest.Mock
      mockCreateBrowserClient.mockReturnValue(mockSupabase)

      const result = await signUp('new@example.com', 'password123', 'New User')
      expect(result).toEqual(mockResponse)
      expect(mockSupabase.auth.signUp).toHaveBeenCalledWith({
        email: 'new@example.com',
        password: 'password123',
        options: {
          data: {
            full_name: 'New User',
          },
        },
      })
    })

    it('should handle signup errors', async () => {
      const mockResponse = {
        data: null,
        error: { message: 'Email already exists' },
      }

      const mockSupabase = {
        auth: {
          signUp: jest.fn().mockResolvedValue(mockResponse),
        },
      }

      const mockCreateBrowserClient = createBrowserClient as jest.Mock
      mockCreateBrowserClient.mockReturnValue(mockSupabase)

      const result = await signUp('existing@example.com', 'password123', 'User')
      expect(result.error).toBeTruthy()
      expect(result.data).toBeNull()
    })
  })

  describe('Role Checking Functions', () => {
    const mockEmployee = {
      id: 'emp-123',
      email: 'employee@test.com',
      role: 'employee' as const,
      full_name: 'Employee User',
      team_id: 'team-1',
      annual_leave_days: 21,
      used_leave_days: 5,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    const mockTeamLead = {
      ...mockEmployee,
      id: 'lead-123',
      email: 'lead@test.com',
      role: 'team_lead' as const,
    }

    const mockAdmin = {
      ...mockEmployee,
      id: 'admin-123',
      email: 'admin@test.com',
      role: 'admin' as const,
    }

    const mockAccountant = {
      ...mockEmployee,
      id: 'acc-123',
      email: 'accountant@test.com',
      role: 'accountant' as const,
    }

    describe('hasRole', () => {
      it('should return true when user has the specified role', () => {
        expect(hasRole(mockEmployee, 'employee')).toBe(true)
        expect(hasRole(mockTeamLead, 'team_lead')).toBe(true)
        expect(hasRole(mockAdmin, 'admin')).toBe(true)
      })

      it('should return false when user does not have the specified role', () => {
        expect(hasRole(mockEmployee, 'admin')).toBe(false)
        expect(hasRole(mockTeamLead, 'employee')).toBe(false)
      })

      it('should return false when user is null', () => {
        expect(hasRole(null, 'admin')).toBe(false)
      })
    })

    describe('hasAnyRole', () => {
      it('should return true when user has any of the specified roles', () => {
        expect(hasAnyRole(mockEmployee, ['employee', 'admin'])).toBe(true)
        expect(hasAnyRole(mockTeamLead, ['team_lead', 'team_leader'])).toBe(true)
        expect(hasAnyRole(mockAdmin, ['employee', 'team_lead', 'admin'])).toBe(true)
      })

      it('should return false when user has none of the specified roles', () => {
        expect(hasAnyRole(mockEmployee, ['admin', 'team_lead'])).toBe(false)
        expect(hasAnyRole(mockTeamLead, ['admin', 'accountant'])).toBe(false)
      })

      it('should return false when user is null', () => {
        expect(hasAnyRole(null, ['admin', 'employee'])).toBe(false)
      })

      it('should handle empty role array', () => {
        expect(hasAnyRole(mockEmployee, [])).toBe(false)
      })
    })

    describe('canApproveLeave', () => {
      it('should return true for team leads', () => {
        expect(canApproveLeave(mockTeamLead)).toBe(true)
      })

      it('should return true for team leaders (alternative naming)', () => {
        const teamLeader = { ...mockTeamLead, role: 'team_leader' as const }
        expect(canApproveLeave(teamLeader)).toBe(true)
      })

      it('should return true for admins', () => {
        expect(canApproveLeave(mockAdmin)).toBe(true)
      })

      it('should return false for employees', () => {
        expect(canApproveLeave(mockEmployee)).toBe(false)
      })

      it('should return false for accountants', () => {
        expect(canApproveLeave(mockAccountant)).toBe(false)
      })

      it('should return false when user is null', () => {
        expect(canApproveLeave(null)).toBe(false)
      })
    })

    describe('canViewReports', () => {
      it('should return true for accountants', () => {
        expect(canViewReports(mockAccountant)).toBe(true)
      })

      it('should return true for admins', () => {
        expect(canViewReports(mockAdmin)).toBe(true)
      })

      it('should return false for employees', () => {
        expect(canViewReports(mockEmployee)).toBe(false)
      })

      it('should return false for team leads', () => {
        expect(canViewReports(mockTeamLead)).toBe(false)
      })

      it('should return false when user is null', () => {
        expect(canViewReports(null)).toBe(false)
      })
    })

    describe('canManageUsers', () => {
      it('should return true for admins', () => {
        expect(canManageUsers(mockAdmin)).toBe(true)
      })

      it('should return false for employees', () => {
        expect(canManageUsers(mockEmployee)).toBe(false)
      })

      it('should return false for team leads', () => {
        expect(canManageUsers(mockTeamLead)).toBe(false)
      })

      it('should return false for accountants', () => {
        expect(canManageUsers(mockAccountant)).toBe(false)
      })

      it('should return false when user is null', () => {
        expect(canManageUsers(null)).toBe(false)
      })
    })
  })
})