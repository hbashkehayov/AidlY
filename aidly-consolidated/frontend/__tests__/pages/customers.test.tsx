import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Mock next/navigation
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => '/customers',
  useSearchParams: () => new URLSearchParams(),
}));

// Mock the API
const mockClients = [
  {
    id: '1',
    name: 'John Doe',
    email: 'john@example.com',
    company: 'Acme Corp',
    is_vip: true,
    created_at: '2025-01-01T00:00:00Z',
  },
  {
    id: '2',
    name: 'Jane Smith',
    email: 'jane@example.com',
    company: 'Tech Inc',
    is_vip: false,
    created_at: '2025-01-02T00:00:00Z',
  },
];

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: {
    clients: {
      list: jest.fn().mockResolvedValue({
        data: {
          data: mockClients,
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

describe('Customers Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'admin', name: 'Admin' }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders customers page', async () => {
    const CustomersPage = require('@/app/(app)/customers/page').default;

    render(<CustomersPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Customers')).toBeInTheDocument();
    });
  });

  it('displays customer list', async () => {
    const CustomersPage = require('@/app/(app)/customers/page').default;

    render(<CustomersPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.getByText('Jane Smith')).toBeInTheDocument();
    });
  });

  it('displays customer emails', async () => {
    const CustomersPage = require('@/app/(app)/customers/page').default;

    render(<CustomersPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('john@example.com')).toBeInTheDocument();
    });
  });

  it('shows customer statistics', async () => {
    const CustomersPage = require('@/app/(app)/customers/page').default;

    render(<CustomersPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      // The page shows "Total Customers" as a stats card label
      expect(screen.getByText('Total Customers')).toBeInTheDocument();
    });
  });

  it('has search input', async () => {
    const CustomersPage = require('@/app/(app)/customers/page').default;

    render(<CustomersPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/search/i)).toBeInTheDocument();
    });
  });

  it('shows blocked customers stat', async () => {
    const CustomersPage = require('@/app/(app)/customers/page').default;

    render(<CustomersPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      // The page shows "Blocked Customers" as a stats card label
      expect(screen.getByText('Blocked Customers')).toBeInTheDocument();
    });
  });
});
