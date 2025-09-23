// Load comprehensive Node.js polyfills for MSW compatibility - MUST BE FIRST
require('./__tests__/setup-node-polyfills.js')

// Learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom'

// Mock environment variables
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key'
process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000'
process.env.NEXT_PUBLIC_APP_NAME = 'Absensio Test'

// Mock NextResponse and NextRequest for API route testing
const mockNextResponse = {
  json: jest.fn((data, init = {}) => {
    const status = init.status || 200
    return Promise.resolve({
      status,
      statusText: init.statusText || 'OK',
      json: () => Promise.resolve(data),
      text: () => Promise.resolve(JSON.stringify(data)),
      ok: status >= 200 && status < 300,
      headers: new Map()
    })
  }),
  redirect: jest.fn((url, init = {}) => ({
    status: init.status || 302,
    headers: new Map([['Location', url]])
  }))
}

const mockNextRequest = jest.fn().mockImplementation((url, init = {}) => {
  const request = {
    url,
    method: init.method || 'GET',
    headers: new Map(Object.entries(init.headers || {})),
    json: async () => {
      try {
        return JSON.parse(init.body || '{}')
      } catch {
        return {}
      }
    },
    text: async () => init.body || '',
    formData: async () => {
      const formData = new Map()
      // Mock formData implementation
      formData.get = jest.fn((key) => {
        if (key === 'file') {
          return { name: 'test.pdf', type: 'application/pdf', size: 1024 }
        }
        return null
      })
      return formData
    }
  }
  return request
})

jest.mock('next/server', () => ({
  NextResponse: mockNextResponse,
  NextRequest: mockNextRequest
}))

// Mock Next.js router
jest.mock('next/navigation', () => ({
  useRouter() {
    return {
      push: jest.fn(),
      replace: jest.fn(),
      prefetch: jest.fn(),
      back: jest.fn(),
      reload: jest.fn(),
      forward: jest.fn(),
      pathname: '/',
      query: {},
      asPath: '/',
      basePath: '',
    }
  },
  usePathname() {
    return '/'
  },
  useSearchParams() {
    return new URLSearchParams()
  },
  useParams() {
    return {}
  },
}))

// Mock Supabase client
jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(() => ({
    auth: {
      getUser: jest.fn(() => Promise.resolve({
        data: {
          user: {
            id: 'test-user-id',
            email: 'test@example.com',
            user_metadata: {
              full_name: 'Test User',
              role: 'employee'
            }
          }
        },
        error: null
      })),
      signInWithPassword: jest.fn(() => Promise.resolve({
        data: { user: { id: 'test-user' }, session: { access_token: 'token' } },
        error: null
      })),
      signOut: jest.fn(() => Promise.resolve({ error: null })),
      signUp: jest.fn(() => Promise.resolve({
        data: { user: { id: 'new-user' }, session: null },
        error: null
      })),
      onAuthStateChange: jest.fn(() => ({
        data: { subscription: { unsubscribe: jest.fn() } }
      })),
      getSession: jest.fn(() => Promise.resolve({
        data: { session: { access_token: 'token', user: { id: 'test-user' } } },
        error: null
      })),
    },
    from: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      neq: jest.fn().mockReturnThis(),
      gt: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      lt: jest.fn().mockReturnThis(),
      lte: jest.fn().mockReturnThis(),
      like: jest.fn().mockReturnThis(),
      ilike: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      single: jest.fn(() => Promise.resolve({
        data: {
          id: 'test-user-id',
          annual_leave_days: 21,
          used_leave_days: 5
        },
        error: null
      })),
      limit: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
    })),
    storage: {
      from: jest.fn(() => ({
        upload: jest.fn(),
        download: jest.fn(),
        remove: jest.fn(),
        list: jest.fn(),
        getPublicUrl: jest.fn(),
      })),
    },
  })),
}))

// Mock Supabase server client
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve({
    auth: {
      getUser: jest.fn(),
      signInWithPassword: jest.fn(),
      signOut: jest.fn(),
      signUp: jest.fn(),
      getSession: jest.fn(),
    },
    from: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      neq: jest.fn().mockReturnThis(),
      single: jest.fn(),
      limit: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
    })),
  })),
}))

// Mock window.matchMedia (only in jsdom environment)
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation(query => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(), // deprecated
      removeListener: jest.fn(), // deprecated
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  })
}

// Mock IntersectionObserver (only if global exists)
if (typeof global !== 'undefined') {
  global.IntersectionObserver = class IntersectionObserver {
    constructor() {}
    disconnect() {}
    observe() {}
    unobserve() {}
    takeRecords() {
      return []
    }
  }

  // Mock ResizeObserver
  global.ResizeObserver = class ResizeObserver {
    constructor() {}
    disconnect() {}
    observe() {}
    unobserve() {}
  }
}

// Suppress console errors in tests (optional)
const originalError = console.error
beforeAll(() => {
  console.error = (...args) => {
    if (
      typeof args[0] === 'string' &&
      (args[0].includes('Warning: ReactDOM.render') ||
        args[0].includes('Warning: useLayoutEffect'))
    ) {
      return
    }
    originalError.call(console, ...args)
  }
})

afterAll(() => {
  console.error = originalError
})

// Global test utilities
global.createMockUser = (overrides = {}) => ({
  id: 'test-user-id',
  email: 'test@example.com',
  full_name: 'Test User',
  role: 'employee',
  team_id: 'test-team-id',
  department: 'Engineering',
  annual_leave_days: 21,
  used_leave_days: 5,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...overrides,
})

global.createMockLeaveRequest = (overrides = {}) => ({
  id: 'test-request-id',
  user_id: 'test-user-id',
  type: 'paid',
  status: 'pending',
  start_date: new Date().toISOString(),
  end_date: new Date(Date.now() + 86400000).toISOString(),
  reason: 'Test reason',
  working_days: 1,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...overrides,
})

// Performance monitoring mock (only if global.performance exists)
if (typeof global !== 'undefined' && global.performance) {
  global.performance.mark = jest.fn()
  global.performance.measure = jest.fn()
}

// Clean up after each test
afterEach(() => {
  jest.clearAllMocks()
})

// Setup MSW for API mocking
try {
  const { server } = require('./__tests__/mocks/server.js')

  // Establish API mocking before all tests.
  beforeAll(() => server.listen({
    onUnhandledRequest: 'warn'
  }))

  // Reset any request handlers that we may add during the tests,
  // so they don't affect other tests.
  afterEach(() => server.resetHandlers())

  // Clean up after the tests are finished.
  afterAll(() => server.close())
} catch (error) {
  // MSW server not available, skip setup
  console.warn('MSW server not available, skipping MSW setup')
}