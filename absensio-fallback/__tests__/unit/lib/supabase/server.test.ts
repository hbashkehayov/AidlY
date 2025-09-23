import { createClient } from '@/lib/supabase/server'

// Mock the Supabase SSR server client
const mockCreateServerClient = jest.fn()

jest.mock('@supabase/ssr', () => ({
  createServerClient: mockCreateServerClient
}))

// Mock Next.js cookies
const mockCookies = {
  getAll: jest.fn(),
  set: jest.fn()
}

jest.mock('next/headers', () => ({
  cookies: jest.fn(() => Promise.resolve(mockCookies))
}))

describe('Supabase Server Client', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
  })

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  })

  test('should create server client with correct parameters', async () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)
    mockCookies.getAll.mockReturnValue([
      { name: 'session', value: 'session-value' }
    ])

    const client = await createClient()

    expect(mockCreateServerClient).toHaveBeenCalledWith(
      'https://test.supabase.co',
      'test-anon-key',
      {
        cookies: {
          getAll: expect.any(Function),
          setAll: expect.any(Function)
        }
      }
    )
    expect(client).toBe(mockClient)
  })

  test('should handle cookie operations correctly', async () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)

    const mockCookieData = [
      { name: 'session', value: 'session-value' },
      { name: 'refresh', value: 'refresh-value' }
    ]
    mockCookies.getAll.mockReturnValue(mockCookieData)

    await createClient()

    // Get the cookies configuration passed to createServerClient
    const callArgs = mockCreateServerClient.mock.calls[0]
    const cookiesConfig = callArgs[2].cookies

    // Test getAll function
    const allCookies = cookiesConfig.getAll()
    expect(allCookies).toEqual(mockCookieData)
    expect(mockCookies.getAll).toHaveBeenCalled()
  })

  test('should handle setAll cookie operation', async () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)

    await createClient()

    // Get the cookies configuration
    const callArgs = mockCreateServerClient.mock.calls[0]
    const cookiesConfig = callArgs[2].cookies

    // Test setAll function with successful cookie setting
    const cookiesToSet = [
      { name: 'test-cookie', value: 'test-value', options: { httpOnly: true } },
      { name: 'another-cookie', value: 'another-value', options: { secure: true } }
    ]

    cookiesConfig.setAll(cookiesToSet)

    expect(mockCookies.set).toHaveBeenCalledTimes(2)
    expect(mockCookies.set).toHaveBeenCalledWith('test-cookie', 'test-value', { httpOnly: true })
    expect(mockCookies.set).toHaveBeenCalledWith('another-cookie', 'another-value', { secure: true })
  })

  test('should handle setAll cookie operation with errors gracefully', async () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)

    // Mock cookie.set to throw an error
    mockCookies.set.mockImplementation(() => {
      throw new Error('Cannot set cookies in Server Component')
    })

    await createClient()

    // Get the cookies configuration
    const callArgs = mockCreateServerClient.mock.calls[0]
    const cookiesConfig = callArgs[2].cookies

    // Test setAll function with error handling
    const cookiesToSet = [
      { name: 'test-cookie', value: 'test-value', options: {} }
    ]

    // This should not throw an error due to the try-catch
    expect(() => cookiesConfig.setAll(cookiesToSet)).not.toThrow()
    expect(mockCookies.set).toHaveBeenCalledWith('test-cookie', 'test-value', {})
  })

  test('should handle missing environment variables', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)

    const client = await createClient()

    expect(mockCreateServerClient).toHaveBeenCalledWith(
      undefined,
      undefined,
      expect.objectContaining({
        cookies: expect.any(Object)
      })
    )
    expect(client).toBe(mockClient)
  })

  test('should handle empty cookies array', async () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)
    mockCookies.getAll.mockReturnValue([])

    await createClient()

    const callArgs = mockCreateServerClient.mock.calls[0]
    const cookiesConfig = callArgs[2].cookies

    const allCookies = cookiesConfig.getAll()
    expect(allCookies).toEqual([])
  })

  test('should handle cookies with special characters', async () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)

    const specialCookies = [
      { name: 'session-123', value: 'encoded%20value' },
      { name: 'special_cookie', value: 'value with spaces' }
    ]
    mockCookies.getAll.mockReturnValue(specialCookies)

    await createClient()

    const callArgs = mockCreateServerClient.mock.calls[0]
    const cookiesConfig = callArgs[2].cookies

    const allCookies = cookiesConfig.getAll()
    expect(allCookies).toEqual(specialCookies)
  })

  test('should handle empty setAll array', async () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)

    await createClient()

    const callArgs = mockCreateServerClient.mock.calls[0]
    const cookiesConfig = callArgs[2].cookies

    cookiesConfig.setAll([])
    expect(mockCookies.set).not.toHaveBeenCalled()
  })

  test('should handle partial cookie setting failures', async () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)

    // Mock first call to succeed, second to fail
    mockCookies.set
      .mockImplementationOnce(() => {}) // Success
      .mockImplementationOnce(() => {
        throw new Error('Cannot set cookie')
      })

    await createClient()

    const callArgs = mockCreateServerClient.mock.calls[0]
    const cookiesConfig = callArgs[2].cookies

    const cookiesToSet = [
      { name: 'success-cookie', value: 'success-value', options: {} },
      { name: 'fail-cookie', value: 'fail-value', options: {} }
    ]

    // Should not throw despite partial failure
    expect(() => cookiesConfig.setAll(cookiesToSet)).not.toThrow()
    expect(mockCookies.set).toHaveBeenCalledTimes(2)
  })

  test('should handle cookies promise rejection', async () => {
    const { cookies } = require('next/headers')
    cookies.mockRejectedValueOnce(new Error('Headers error'))

    await expect(createClient()).rejects.toThrow('Headers error')
  })

  test('should handle null return from createServerClient', async () => {
    mockCreateServerClient.mockReturnValue(null)

    const client = await createClient()
    expect(client).toBeNull()
  })

  test('should handle complex cookie options', async () => {
    const mockClient = { auth: {}, from: jest.fn() }
    mockCreateServerClient.mockReturnValue(mockClient)

    await createClient()

    const callArgs = mockCreateServerClient.mock.calls[0]
    const cookiesConfig = callArgs[2].cookies

    const complexCookies = [
      {
        name: 'complex-cookie',
        value: 'complex-value',
        options: {
          httpOnly: true,
          secure: true,
          sameSite: 'strict',
          maxAge: 3600,
          path: '/admin'
        }
      }
    ]

    cookiesConfig.setAll(complexCookies)

    expect(mockCookies.set).toHaveBeenCalledWith(
      'complex-cookie',
      'complex-value',
      {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        maxAge: 3600,
        path: '/admin'
      }
    )
  })
})