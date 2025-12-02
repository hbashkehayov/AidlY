import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Mock next/navigation
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => '/tickets',
  useSearchParams: () => new URLSearchParams(),
}));

// Mock use-realtime-updates
jest.mock('@/lib/use-realtime-updates', () => ({
  useRealtimeUpdates: () => ({
    checkForNewTickets: jest.fn(),
    hasPermission: true,
  }),
}));

// Mock the API
const mockTickets = [
  {
    id: '1',
    ticket_number: 'TKT-001',
    subject: 'First Ticket',
    status: 'open',
    priority: 'high',
    created_at: '2025-01-01T00:00:00Z',
    client: { id: '1', name: 'Client One' },
    assigned_agent: null,
  },
  {
    id: '2',
    ticket_number: 'TKT-002',
    subject: 'Second Ticket',
    status: 'pending',
    priority: 'medium',
    created_at: '2025-01-02T00:00:00Z',
    client: { id: '2', name: 'Client Two' },
    assigned_agent: { id: '1', name: 'Agent One' },
  },
];

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: {
    tickets: {
      list: jest.fn().mockResolvedValue({
        data: {
          data: mockTickets,
          meta: { current_page: 1, last_page: 1, per_page: 10, total: 2 },
        },
      }),
      create: jest.fn().mockResolvedValue({ data: { success: true } }),
      update: jest.fn().mockResolvedValue({ data: { success: true } }),
      delete: jest.fn().mockResolvedValue({ data: { success: true } }),
    },
    users: {
      assignable: jest.fn().mockResolvedValue({ data: { data: [] } }),
    },
    clients: {
      list: jest.fn().mockResolvedValue({ data: { data: [] } }),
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

describe('Tickets Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'admin', name: 'Admin' }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders tickets page', async () => {
    const TicketsPage = require('@/app/(app)/tickets/page').default;

    render(<TicketsPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Tickets')).toBeInTheDocument();
    });
  });

  it('displays ticket list', async () => {
    const TicketsPage = require('@/app/(app)/tickets/page').default;

    render(<TicketsPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('TKT-001')).toBeInTheDocument();
      expect(screen.getByText('First Ticket')).toBeInTheDocument();
    });
  });

  it('shows status badges', async () => {
    const TicketsPage = require('@/app/(app)/tickets/page').default;

    render(<TicketsPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Open')).toBeInTheDocument();
    });
  });

  it('shows priority badges', async () => {
    const TicketsPage = require('@/app/(app)/tickets/page').default;

    render(<TicketsPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('High')).toBeInTheDocument();
    });
  });

  it('has search input', async () => {
    const TicketsPage = require('@/app/(app)/tickets/page').default;

    render(<TicketsPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/search/i)).toBeInTheDocument();
    });
  });

  it('has create ticket button', async () => {
    const TicketsPage = require('@/app/(app)/tickets/page').default;

    render(<TicketsPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      const createButton = screen.queryByRole('button', { name: /create|new/i });
      expect(createButton || screen.queryByText(/create/i)).toBeTruthy();
    });
  });
});

describe('Tickets Page - Agent View', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'agent', name: 'Agent' }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders for agent user', async () => {
    const TicketsPage = require('@/app/(app)/tickets/page').default;

    render(<TicketsPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Tickets')).toBeInTheDocument();
    });
  });
});
