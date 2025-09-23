import { createClient } from '@/lib/supabase/client'

// Mock the Supabase SSR client
const mockCreateBrowserClient = jest.fn()

jest.mock('@supabase/ssr', () => ({
  createBrowserClient: mockCreateBrowserClient
}))

describe('Supabase Client', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
  })

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  })

  test('should create browser client with correct parameters', () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateBrowserClient.mockReturnValue(mockClient)

    const client = createClient()

    expect(mockCreateBrowserClient).toHaveBeenCalledWith(
      'https://test.supabase.co',
      'test-anon-key'
    )
    expect(client).toBe(mockClient)
  })

  test('should handle missing environment variables', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateBrowserClient.mockReturnValue(mockClient)

    const client = createClient()

    expect(mockCreateBrowserClient).toHaveBeenCalledWith(
      undefined,
      undefined
    )
    expect(client).toBe(mockClient)
  })

  test('should handle empty environment variables', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = ''
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ''

    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateBrowserClient.mockReturnValue(mockClient)

    const client = createClient()

    expect(mockCreateBrowserClient).toHaveBeenCalledWith(
      '',
      ''
    )
    expect(client).toBe(mockClient)
  })

  test('should return client with expected interface', () => {
    const mockClient = {
      auth: {
        getUser: jest.fn(),
        signIn: jest.fn(),
        signOut: jest.fn()
      },
      from: jest.fn(() => ({
        select: jest.fn(),
        insert: jest.fn(),
        update: jest.fn(),
        delete: jest.fn()
      }))
    }
    mockCreateBrowserClient.mockReturnValue(mockClient)

    const client = createClient()

    expect(client).toHaveProperty('auth')
    expect(client).toHaveProperty('from')
    expect(typeof client.from).toBe('function')
  })

  test('should handle special characters in environment variables', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-123.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key-with-special-chars_123'

    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateBrowserClient.mockReturnValue(mockClient)

    const client = createClient()

    expect(mockCreateBrowserClient).toHaveBeenCalledWith(
      'https://test-123.supabase.co',
      'test-anon-key-with-special-chars_123'
    )
    expect(client).toBe(mockClient)
  })

  test('should handle null return from createBrowserClient', () => {
    mockCreateBrowserClient.mockReturnValue(null)

    const client = createClient()

    expect(client).toBeNull()
  })

  test('should handle undefined return from createBrowserClient', () => {
    mockCreateBrowserClient.mockReturnValue(undefined)

    const client = createClient()

    expect(client).toBeUndefined()
  })

  test('should call createBrowserClient exactly once per call', () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateBrowserClient.mockReturnValue(mockClient)

    createClient()
    createClient()
    createClient()

    expect(mockCreateBrowserClient).toHaveBeenCalledTimes(3)
  })
})