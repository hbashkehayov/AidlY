const nextJest = require('next/jest')

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
})

// Add any custom config to be passed to Jest
const customJestConfig = {
  // Setup files to run after the testing framework is installed
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],

  // Module name mapper for handling CSS imports and path aliases
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@/components/(.*)$': '<rootDir>/src/components/$1',
    '^@/lib/(.*)$': '<rootDir>/src/lib/$1',
    '^@/hooks/(.*)$': '<rootDir>/src/lib/hooks/$1',
    '^@/utils/(.*)$': '<rootDir>/src/lib/utils/$1',
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
  },

  // Test environment
  testEnvironment: 'jest-environment-jsdom',

  // Test patterns
  testMatch: [
    '**/__tests__/**/*.(test|spec).[jt]s?(x)',
    '**/?(*.)+(spec|test).[jt]s?(x)',
  ],

  // Coverage configuration
  collectCoverage: false, // Set to true when running coverage
  collectCoverageFrom: [
    'src/**/*.{js,jsx,ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.stories.{js,jsx,ts,tsx}',
    '!src/**/_*.{js,jsx,ts,tsx}',
    '!src/**/index.ts',
    '!src/app/**/layout.tsx',
    '!src/app/**/page.tsx',
    '!src/middleware.ts',
  ],

  // Coverage thresholds
  coverageThreshold: {
    global: {
      branches: 85,
      functions: 95,
      lines: 90,
      statements: 90,
    },
  },

  // Coverage reporters
  coverageReporters: ['text', 'text-summary', 'lcov', 'html', 'json'],

  // Ignore patterns
  testPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/.next/',
    '<rootDir>/out/',
    '<rootDir>/coverage/',
    '<rootDir>/playwright/',
    '<rootDir>/e2e/',
    '<rootDir>/__tests__/e2e/',
  ],

  // Transform ignore patterns
  transformIgnorePatterns: [
    'node_modules/(?!(uuid|@supabase|@radix-ui)/)',
  ],

  // Module directories
  moduleDirectories: ['node_modules', '<rootDir>'],

  // Verbose output
  verbose: true,

  // Max workers for parallel testing
  maxWorkers: '50%',

  // Bail on first test failure (useful in CI)
  bail: false,

  // Clear mocks automatically between every test
  clearMocks: true,

  // Restore mocks automatically between every test
  restoreMocks: true,

  // Reset mocks automatically between every test
  resetMocks: false,

  // Test timeout
  testTimeout: 10000,

  // Watch plugins for better developer experience
  watchPlugins: [
    'jest-watch-typeahead/filename',
    'jest-watch-typeahead/testname',
  ],

  // Projects for different test types (commented out for now)
  // projects: [
  //   {
  //     displayName: 'unit',
  //     testMatch: ['<rootDir>/__tests__/unit/**/*.test.[jt]s?(x)'],
  //     testEnvironment: 'jest-environment-jsdom',
  //     setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  //   },
  //   {
  //     displayName: 'component',
  //     testMatch: ['<rootDir>/__tests__/component/**/*.test.[jt]sx'],
  //     testEnvironment: 'jest-environment-jsdom',
  //     setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  //   },
  //   {
  //     displayName: 'integration',
  //     testMatch: ['<rootDir>/__tests__/integration/**/*.test.[jt]s?(x)'],
  //     testEnvironment: 'node',
  //     setupFilesAfterEnv: ['<rootDir>/jest.setup.node.js'],
  //   },
  // ],
}

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = createJestConfig(customJestConfig)