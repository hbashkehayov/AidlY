// Jest setup file for global test configuration
require('@testing-library/jest-dom')

// Mock environment variables
process.env.NODE_ENV = 'test'
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key'
process.env.RESEND_API_KEY = 'test-resend-key'
process.env.RESEND_FROM_EMAIL = 'test@example.com'

// Mock Next.js router
jest.mock('next/navigation', () => ({
  useRouter() {
    return {
      push: jest.fn(),
      replace: jest.fn(),
      prefetch: jest.fn(),
      back: jest.fn(),
      pathname: '/',
      route: '/',
      asPath: '/',
      query: {},
    }
  },
  useSearchParams() {
    return new URLSearchParams()
  },
  usePathname() {
    return '/'
  },
}))

// Mock Next.js Image component
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props) => {
    return React.createElement('img', props)
  },
}))

// Mock Next.js cookies
jest.mock('next/headers', () => ({
  cookies: jest.fn(() => ({
    get: jest.fn((name) => ({
      value: name === 'sb-access-token' ? 'mock-access-token' : 'mock-refresh-token'
    })),
    set: jest.fn(),
    delete: jest.fn(),
    getAll: jest.fn(() => [])
  }))
}))

// Mock Next.js headers
jest.mock('next/headers', () => ({
  ...jest.requireActual('next/headers'),
  cookies: jest.fn(() => ({
    get: jest.fn((name) => ({
      value: name === 'sb-access-token' ? 'mock-access-token' : 'mock-refresh-token'
    })),
    set: jest.fn(),
    delete: jest.fn(),
    getAll: jest.fn(() => [])
  })),
  headers: jest.fn(() => new Map())
}))

// Global test helpers
global.fetch = jest.fn()

// Cleanup function
afterEach(() => {
  jest.clearAllMocks()
})