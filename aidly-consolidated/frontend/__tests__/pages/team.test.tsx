import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => '/team',
  useSearchParams: () => new URLSearchParams(),
}));

// Mock the API
const mockUsers = [
  {
    id: '1',
    name: 'Admin User',
    email: 'admin@example.com',
    role: 'admin',
    is_active: true,
    created_at: '2024-01-01T00:00:00Z',
  },
  {
    id: '2',
    name: 'Agent User',
    email: 'agent@example.com',
    role: 'agent',
    is_active: true,
    created_at: '2024-06-01T00:00:00Z',
  },
];

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: {
    users: {
      list: jest.fn().mockResolvedValue({
        data: {
          data: mockUsers,
          meta: { current_page: 1, last_page: 1, per_page: 10, total: 2 },
        },
      }),
      create: jest.fn().mockResolvedValue({ data: { success: true } }),
      update: jest.fn().mockResolvedValue({ data: { success: true } }),
      delete: jest.fn().mockResolvedValue({ data: { success: true } }),
    },
  },
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe('Team Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'admin', name: 'Admin' }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders team page', async () => {
    const TeamPage = require('@/app/(app)/team/page').default;

    render(<TeamPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Team')).toBeInTheDocument();
    });
  });

  it('displays team members', async () => {
    const TeamPage = require('@/app/(app)/team/page').default;

    render(<TeamPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Admin User')).toBeInTheDocument();
      expect(screen.getByText('Agent User')).toBeInTheDocument();
    });
  });

  it('shows user emails', async () => {
    const TeamPage = require('@/app/(app)/team/page').default;

    render(<TeamPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('admin@example.com')).toBeInTheDocument();
    });
  });

  it('shows user roles', async () => {
    const TeamPage = require('@/app/(app)/team/page').default;

    render(<TeamPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      // The page shows "Administrators" as a stats card label
      expect(screen.getByText('Administrators')).toBeInTheDocument();
    });
  });

  it('has search input', async () => {
    const TeamPage = require('@/app/(app)/team/page').default;

    render(<TeamPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/search/i)).toBeInTheDocument();
    });
  });
});
