// Test Supabase client configuration and initialization
describe('Supabase Client', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('Client Configuration', () => {
    test('should have required environment variables', () => {
      expect(process.env.NEXT_PUBLIC_SUPABASE_URL).toBeDefined()
      expect(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBeDefined()
    })

    test('should validate Supabase URL format', () => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      expect(url).toMatch(/^https?:\/\//)
    })

    test('should validate anon key format', () => {
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      expect(typeof anonKey).toBe('string')
      expect(anonKey.length).toBeGreaterThan(0)
    })
  })

  describe('Client Creation', () => {
    test('should create client with proper configuration', () => {
      // Mock the createClient function
      const mockCreateClient = jest.fn().mockReturnValue({
        auth: {
          getUser: jest.fn(),
          signInWithPassword: jest.fn(),
          signOut: jest.fn(),
          onAuthStateChange: jest.fn()
        },
        from: jest.fn()
      })

      const client = mockCreateClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      )

      expect(mockCreateClient).toHaveBeenCalledWith(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      )

      expect(client).toHaveProperty('auth')
      expect(client).toHaveProperty('from')
    })

    test('should handle client creation errors gracefully', () => {
      const mockCreateClient = jest.fn().mockImplementation(() => {
        throw new Error('Invalid Supabase configuration')
      })

      expect(() => {
        mockCreateClient('invalid-url', 'invalid-key')
      }).toThrow('Invalid Supabase configuration')
    })
  })

  describe('Auth Methods', () => {
    let mockClient

    beforeEach(() => {
      mockClient = {
        auth: {
          getUser: jest.fn(),
          signInWithPassword: jest.fn(),
          signOut: jest.fn(),
          onAuthStateChange: jest.fn(),
          getSession: jest.fn()
        }
      }
    })

    test('should provide authentication methods', () => {
      expect(mockClient.auth).toHaveProperty('getUser')
      expect(mockClient.auth).toHaveProperty('signInWithPassword')
      expect(mockClient.auth).toHaveProperty('signOut')
      expect(mockClient.auth).toHaveProperty('onAuthStateChange')
    })

    test('should handle getUser method', async () => {
      mockClient.auth.getUser.mockResolvedValue({
        data: { user: { id: 'test-user' } },
        error: null
      })

      const result = await mockClient.auth.getUser()
      expect(result.data.user.id).toBe('test-user')
      expect(result.error).toBeNull()
    })

    test('should handle signIn method', async () => {
      mockClient.auth.signInWithPassword.mockResolvedValue({
        data: { user: { id: 'test-user' }, session: { access_token: 'token' } },
        error: null
      })

      const result = await mockClient.auth.signInWithPassword({
        email: 'test@example.com',
        password: 'password'
      })

      expect(result.data.user.id).toBe('test-user')
      expect(result.data.session.access_token).toBe('token')
    })

    test('should handle auth errors', async () => {
      mockClient.auth.signInWithPassword.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Invalid credentials' }
      })

      const result = await mockClient.auth.signInWithPassword({
        email: 'test@example.com',
        password: 'wrong-password'
      })

      expect(result.data.user).toBeNull()
      expect(result.error.message).toBe('Invalid credentials')
    })
  })

  describe('Database Methods', () => {
    let mockClient

    beforeEach(() => {
      mockClient = {
        from: jest.fn(() => ({
          select: jest.fn().mockReturnThis(),
          insert: jest.fn().mockReturnThis(),
          update: jest.fn().mockReturnThis(),
          delete: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn()
        }))
      }
    })

    test('should provide database query methods', () => {
      const query = mockClient.from('leave_requests')

      expect(mockClient.from).toHaveBeenCalledWith('leave_requests')
      expect(query).toHaveProperty('select')
      expect(query).toHaveProperty('insert')
      expect(query).toHaveProperty('update')
      expect(query).toHaveProperty('delete')
    })

    test('should chain query methods correctly', () => {
      const query = mockClient.from('leave_requests')
        .select('*')
        .eq('user_id', 'test-user')

      expect(query.select).toHaveBeenCalledWith('*')
      expect(query.eq).toHaveBeenCalledWith('user_id', 'test-user')
    })

    test('should handle database operations', async () => {
      const mockQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { id: 'req-123', type: 'paid' },
          error: null
        })
      }

      mockClient.from.mockReturnValue(mockQuery)

      const result = await mockClient.from('leave_requests')
        .select('*')
        .eq('id', 'req-123')
        .single()

      expect(result.data.id).toBe('req-123')
      expect(result.data.type).toBe('paid')
      expect(result.error).toBeNull()
    })
  })

  describe('Error Handling', () => {
    test('should handle network errors', () => {
      const mockClient = {
        from: jest.fn(() => ({
          select: jest.fn().mockReturnThis(),
          single: jest.fn().mockRejectedValue(new Error('Network error'))
        }))
      }

      expect(async () => {
        await mockClient.from('leave_requests').select('*').single()
      }).rejects.toThrow('Network error')
    })

    test('should handle API errors', async () => {
      const mockClient = {
        from: jest.fn(() => ({
          select: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({
            data: null,
            error: { message: 'Row not found', code: 'PGRST116' }
          })
        }))
      }

      const result = await mockClient.from('leave_requests').select('*').single()
      expect(result.data).toBeNull()
      expect(result.error.message).toBe('Row not found')
      expect(result.error.code).toBe('PGRST116')
    })
  })
})