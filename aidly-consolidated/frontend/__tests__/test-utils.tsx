import React, { ReactElement } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';

// Create a new QueryClient for each test
const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        staleTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });

// Mock sidebar context
const MockSidebarProvider = ({ children }: { children: React.ReactNode }) => {
  return <>{children}</>;
};

// All providers wrapper
function AllTheProviders({ children }: { children: React.ReactNode }) {
  const queryClient = createTestQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="light">
        <MockSidebarProvider>
          {children}
        </MockSidebarProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

const customRender = (
  ui: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>
) => render(ui, { wrapper: AllTheProviders, ...options });

// Re-export everything
export * from '@testing-library/react';
export { customRender as render };

// Mock data factories
export const mockUser = (overrides = {}) => ({
  id: '1',
  name: 'Test User',
  email: 'test@example.com',
  role: 'admin',
  avatar_url: null,
  is_active: true,
  two_factor_enabled: false,
  last_login_at: '2025-01-01T00:00:00Z',
  created_at: '2025-01-01T00:00:00Z',
  ...overrides,
});

export const mockTicket = (overrides = {}) => ({
  id: '1',
  ticket_number: 'TKT-001',
  subject: 'Test Ticket',
  content: 'This is a test ticket',
  status: 'open',
  priority: 'medium',
  source: 'web_form',
  client_id: '1',
  assigned_agent_id: null,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
  client: {
    id: '1',
    name: 'Test Client',
    email: 'client@example.com',
  },
  assigned_agent: null,
  ...overrides,
});

export const mockClient = (overrides = {}) => ({
  id: '1',
  name: 'Test Client',
  email: 'client@example.com',
  phone: '+1234567890',
  company: 'Test Company',
  is_vip: false,
  custom_fields: {},
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
  ...overrides,
});

export const mockNotification = (overrides = {}) => ({
  id: '1',
  type: 'ticket_created',
  title: 'New Ticket',
  message: 'A new ticket has been created',
  read_at: null,
  created_at: '2025-01-01T00:00:00Z',
  data: {},
  ...overrides,
});

export const mockDashboardStats = () => ({
  total_tickets: 150,
  open_tickets: 45,
  pending_tickets: 30,
  resolved_tickets: 60,
  closed_tickets: 15,
  avg_response_time: '2.5 hours',
  avg_resolution_time: '24 hours',
  satisfaction_rate: 92,
  tickets_today: 12,
  tickets_this_week: 75,
});

export const mockComment = (overrides = {}) => ({
  id: '1',
  ticket_id: '1',
  content: 'Test comment',
  is_internal_note: false,
  user_id: '1',
  client_id: null,
  created_at: '2025-01-01T00:00:00Z',
  user: mockUser(),
  ...overrides,
});

// Setup localStorage with user
export const setupAuthenticatedUser = (user = mockUser()) => {
  localStorage.setItem('auth_token', 'mock-token');
  localStorage.setItem('user', JSON.stringify(user));
};

// Clear auth
export const clearAuth = () => {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('user');
};

// Wait for element to be removed
export const waitForElementToBeRemoved = async (callback: () => HTMLElement | null) => {
  return new Promise<void>((resolve) => {
    const check = () => {
      if (!callback()) {
        resolve();
      } else {
        setTimeout(check, 50);
      }
    };
    check();
  });
};
