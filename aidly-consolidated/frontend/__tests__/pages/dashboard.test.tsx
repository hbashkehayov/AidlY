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
  usePathname: () => '/dashboard',
}));

// Mock recharts
jest.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AreaChart: () => <div data-testid="area-chart">Chart</div>,
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  PieChart: () => <div data-testid="pie-chart">Pie</div>,
  Pie: () => null,
  Cell: () => null,
  Legend: () => null,
  LineChart: () => <div>Line</div>,
  Line: () => null,
  BarChart: () => <div>Bar</div>,
  Bar: () => null,
}));

// Mock the API
jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: {
    analytics: {
      dashboard: {
        stats: jest.fn().mockResolvedValue({
          data: {
            data: {
              total_tickets: 150,
              open_tickets: 45,
              pending_tickets: 30,
              resolved_tickets: 60,
            },
          },
        }),
        trends: jest.fn().mockResolvedValue({
          data: { data: [] },
        }),
      },
    },
    tickets: {
      list: jest.fn().mockResolvedValue({
        data: {
          data: [
            {
              id: '1',
              ticket_number: 'TKT-001',
              subject: 'Test Ticket',
              status: 'open',
              priority: 'high',
              created_at: '2025-01-01T00:00:00Z',
              client: { name: 'Client' },
              assigned_agent: null,
            },
          ],
        },
      }),
    },
  },
}));

// Simple wrapper
const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe('Dashboard Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'admin', name: 'Admin' }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders without crashing', async () => {
    const DashboardPage = require('@/app/(app)/dashboard/page').default;

    render(<DashboardPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      // Should render something
      expect(document.body).toBeTruthy();
    });
  });

  it('redirects agent users', async () => {
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'agent', name: 'Agent' }));

    const DashboardPage = require('@/app/(app)/dashboard/page').default;

    render(<DashboardPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/dashboard/agent');
    });
  });
});
