/**
 * Complete test coverage for auth utilities
 */

import {
  getCurrentUser,
  signIn,
  signOut,
  signUp,
  getUserRole,
  hasPermission,
  canApproveLeaveRequest,
  canViewAllRequests,
  canManageUsers,
  canViewReports,
  isAdmin,
  isTeamLead,
  isAccountant,
  isEmployee
} from '@/lib/auth'

// Mock Supabase clients
const mockServerClient = {
  auth: {
    getUser: jest.fn(),
    signInWithPassword: jest.fn(),
    signOut: jest.fn(),
    signUp: jest.fn(),
    updateUser: jest.fn()
  },
  from: jest.fn()
}

const mockBrowserClient = {
  auth: {
    getUser: jest.fn(),
    signInWithPassword: jest.fn(),
    signOut: jest.fn(),
    signUp: jest.fn()
  },
  from: jest.fn()
}

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => mockBrowserClient
}))

jest.mock('@/lib/supabase/server', () => ({
  createClient: () => Promise.resolve(mockServerClient)
}))

describe('Auth Utilities - Complete Coverage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('getCurrentUser', () => {
    test('should return user profile when authenticated', async () => {
      const mockAuthUser = { id: 'user-123', email: 'test@example.com' }
      const mockProfile = {
        id: 'user-123',
        email: 'test@example.com',
        full_name: 'Test User',
        role: 'employee'
      }

      mockServerClient.auth.getUser.mockResolvedValue({
        data: { user: mockAuthUser },
        error: null
      })

      mockServerClient.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: mockProfile,
          error: null
        })
      })

      const user = await getCurrentUser()
      expect(user).toEqual(mockProfile)
      expect(mockServerClient.auth.getUser).toHaveBeenCalled()
      expect(mockServerClient.from).toHaveBeenCalledWith('profiles')
    })

    test('should return null when auth fails', async () => {
      mockServerClient.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: new Error('Auth failed')
      })

      const user = await getCurrentUser()
      expect(user).toBeNull()
    })

    test('should return null when profile fetch fails', async () => {
      mockServerClient.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } },
        error: null
      })

      mockServerClient.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: new Error('Profile not found')
        })
      })

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation()
      const user = await getCurrentUser()

      expect(user).toBeNull()
      expect(consoleSpy).toHaveBeenCalledWith('Error fetching user profile:', expect.any(Error))
      consoleSpy.mockRestore()
    })

    test('should handle exceptions gracefully', async () => {
      mockServerClient.auth.getUser.mockRejectedValue(new Error('Network error'))

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation()
      const user = await getCurrentUser()

      expect(user).toBeNull()
      expect(consoleSpy).toHaveBeenCalledWith('Error in getCurrentUser:', expect.any(Error))
      consoleSpy.mockRestore()
    })
  })

  describe('signIn', () => {
    test('should sign in successfully', async () => {
      const mockData = {
        user: { id: 'user-123' },
        session: { access_token: 'token' }
      }

      mockBrowserClient.auth.signInWithPassword.mockResolvedValue({
        data: mockData,
        error: null
      })

      const result = await signIn('test@example.com', 'password')

      expect(result.data).toEqual(mockData)
      expect(result.error).toBeNull()
      expect(mockBrowserClient.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password'
      })
    })

    test('should return error on failed sign in', async () => {
      const mockError = new Error('Invalid credentials')

      mockBrowserClient.auth.signInWithPassword.mockResolvedValue({
        data: null,
        error: mockError
      })

      const result = await signIn('test@example.com', 'wrong')

      expect(result.data).toBeNull()
      expect(result.error).toEqual(mockError)
    })
  })

  describe('signOut', () => {
    test('should sign out successfully', async () => {
      mockBrowserClient.auth.signOut.mockResolvedValue({
        error: null
      })

      const result = await signOut()

      expect(result.error).toBeNull()
      expect(mockBrowserClient.auth.signOut).toHaveBeenCalled()
    })

    test('should return error on failed sign out', async () => {
      const mockError = new Error('Sign out failed')

      mockBrowserClient.auth.signOut.mockResolvedValue({
        error: mockError
      })

      const result = await signOut()

      expect(result.error).toEqual(mockError)
    })
  })

  describe('signUp', () => {
    test('should sign up successfully and create profile', async () => {
      const mockUser = {
        id: 'new-user-123',
        email: 'new@example.com'
      }

      mockBrowserClient.auth.signUp.mockResolvedValue({
        data: { user: mockUser },
        error: null
      })

      mockBrowserClient.from.mockReturnValue({
        insert: jest.fn().mockResolvedValue({
          data: null,
          error: null
        })
      })

      const result = await signUp('new@example.com', 'password', 'New User')

      expect(result.data.user).toEqual(mockUser)
      expect(result.error).toBeNull()
      expect(mockBrowserClient.from).toHaveBeenCalledWith('profiles')
    })

    test('should handle sign up failure', async () => {
      const mockError = new Error('Email already exists')

      mockBrowserClient.auth.signUp.mockResolvedValue({
        data: null,
        error: mockError
      })

      const result = await signUp('existing@example.com', 'password', 'User')

      expect(result.data).toBeNull()
      expect(result.error).toEqual(mockError)
    })

    test('should handle profile creation failure', async () => {
      const mockUser = { id: 'user-123' }

      mockBrowserClient.auth.signUp.mockResolvedValue({
        data: { user: mockUser },
        error: null
      })

      const profileError = new Error('Profile creation failed')
      mockBrowserClient.from.mockReturnValue({
        insert: jest.fn().mockResolvedValue({
          data: null,
          error: profileError
        })
      })

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation()
      const result = await signUp('new@example.com', 'password', 'User')

      expect(result.error).toEqual(profileError)
      expect(consoleSpy).toHaveBeenCalled()
      consoleSpy.mockRestore()
    })
  })

  describe('Role Checking Functions', () => {
    test('getUserRole should extract role from user', () => {
      expect(getUserRole({ role: 'admin' })).toBe('admin')
      expect(getUserRole({ role: 'employee' })).toBe('employee')
      expect(getUserRole(null)).toBe('employee')
      expect(getUserRole({})).toBe('employee')
    })

    test('isAdmin should check admin role', () => {
      expect(isAdmin('admin')).toBe(true)
      expect(isAdmin('employee')).toBe(false)
      expect(isAdmin('team_lead')).toBe(false)
    })

    test('isTeamLead should check team lead roles', () => {
      expect(isTeamLead('team_lead')).toBe(true)
      expect(isTeamLead('team_leader')).toBe(true)
      expect(isTeamLead('employee')).toBe(false)
      expect(isTeamLead('admin')).toBe(false)
    })

    test('isAccountant should check accountant role', () => {
      expect(isAccountant('accountant')).toBe(true)
      expect(isAccountant('employee')).toBe(false)
      expect(isAccountant('admin')).toBe(false)
    })

    test('isEmployee should check employee role', () => {
      expect(isEmployee('employee')).toBe(true)
      expect(isEmployee('admin')).toBe(false)
      expect(isEmployee('team_lead')).toBe(false)
    })
  })

  describe('Permission Functions', () => {
    test('hasPermission should check role-based permissions', () => {
      expect(hasPermission('admin', 'manage_users')).toBe(true)
      expect(hasPermission('admin', 'approve_leave')).toBe(true)
      expect(hasPermission('admin', 'view_reports')).toBe(true)

      expect(hasPermission('team_lead', 'approve_leave')).toBe(true)
      expect(hasPermission('team_lead', 'view_reports')).toBe(true)
      expect(hasPermission('team_lead', 'manage_users')).toBe(false)

      expect(hasPermission('accountant', 'view_reports')).toBe(true)
      expect(hasPermission('accountant', 'approve_leave')).toBe(false)

      expect(hasPermission('employee', 'view_own')).toBe(true)
      expect(hasPermission('employee', 'approve_leave')).toBe(false)
    })

    test('canApproveLeaveRequest should check approval permissions', () => {
      expect(canApproveLeaveRequest({ role: 'admin' })).toBe(true)
      expect(canApproveLeaveRequest({ role: 'team_lead' })).toBe(true)
      expect(canApproveLeaveRequest({ role: 'employee' })).toBe(false)
      expect(canApproveLeaveRequest(null)).toBe(false)
    })

    test('canViewAllRequests should check viewing permissions', () => {
      expect(canViewAllRequests({ role: 'admin' })).toBe(true)
      expect(canViewAllRequests({ role: 'team_lead' })).toBe(true)
      expect(canViewAllRequests({ role: 'hr' })).toBe(true)
      expect(canViewAllRequests({ role: 'employee' })).toBe(false)
    })

    test('canManageUsers should check user management permissions', () => {
      expect(canManageUsers({ role: 'admin' })).toBe(true)
      expect(canManageUsers({ role: 'hr' })).toBe(true)
      expect(canManageUsers({ role: 'team_lead' })).toBe(false)
      expect(canManageUsers({ role: 'employee' })).toBe(false)
    })

    test('canViewReports should check report viewing permissions', () => {
      expect(canViewReports({ role: 'admin' })).toBe(true)
      expect(canViewReports({ role: 'team_lead' })).toBe(true)
      expect(canViewReports({ role: 'accountant' })).toBe(true)
      expect(canViewReports({ role: 'hr' })).toBe(true)
      expect(canViewReports({ role: 'employee' })).toBe(false)
    })
  })
})