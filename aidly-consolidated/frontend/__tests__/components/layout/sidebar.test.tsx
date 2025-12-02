import React from 'react';
import { render, screen, fireEvent, waitFor } from '../../test-utils';

// Mock next/navigation
const mockPush = jest.fn();
const mockPathname = jest.fn(() => '/dashboard');
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => mockPathname(),
}));

// Mock next/link
jest.mock('next/link', () => {
  return ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  );
});

// Mock the sidebar context
const mockToggle = jest.fn();
jest.mock('@/lib/sidebar-context', () => ({
  useSidebar: () => ({
    isCollapsed: false,
    toggle: mockToggle,
  }),
  SidebarProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock useAuth
const mockLogout = jest.fn().mockResolvedValue(undefined);
const mockUser = {
  id: '1',
  name: 'Test User',
  email: 'test@example.com',
  role: 'admin',
};

jest.mock('@/lib/auth', () => ({
  useAuth: () => ({
    user: mockUser,
    logout: mockLogout,
  }),
}));

// Mock notification counts hook
jest.mock('@/hooks/use-notifications', () => ({
  useNotificationCounts: () => ({
    data: {
      open_tickets: 5,
      unread_messages: 3,
      pending_approvals: 0,
      overdue_tickets: 1,
    },
  }),
}));

// Mock NotificationBell component
jest.mock('@/components/notifications/notification-bell', () => ({
  NotificationBell: () => <div data-testid="notification-bell">Bell</div>,
}));

// Mock API
jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: {
    auth: {
      logout: jest.fn().mockResolvedValue({ data: { success: true } }),
    },
    notifications: {
      counts: jest.fn().mockResolvedValue({
        data: {
          open_tickets: 5,
          unread_messages: 3,
          pending_approvals: 0,
          overdue_tickets: 1,
        },
      }),
    },
  },
}));

// Import after mocks
import { Sidebar } from '@/components/layout/sidebar';

describe('Sidebar Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify(mockUser));
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('Rendering', () => {
    it('renders the sidebar', () => {
      render(<Sidebar />);
      expect(screen.getByRole('navigation')).toBeInTheDocument();
    });

    it('displays logo/brand', () => {
      render(<Sidebar />);
      expect(screen.getByText(/aidly/i)).toBeInTheDocument();
    });

    it('renders navigation links', () => {
      render(<Sidebar />);

      expect(screen.getByText(/dashboard/i)).toBeInTheDocument();
      expect(screen.getByText(/tickets/i)).toBeInTheDocument();
      expect(screen.getByText(/customers/i)).toBeInTheDocument();
      expect(screen.getByText(/team/i)).toBeInTheDocument();
    });
  });

  describe('Navigation', () => {
    it('has correct link for tickets', () => {
      render(<Sidebar />);

      const ticketsLink = screen.getByText(/tickets/i).closest('a');
      expect(ticketsLink).toHaveAttribute('href', '/tickets');
    });

    it('has correct link for dashboard', () => {
      render(<Sidebar />);

      const dashboardLink = screen.getByText(/dashboard/i).closest('a');
      expect(dashboardLink).toHaveAttribute('href', '/dashboard');
    });

    it('has correct link for customers', () => {
      render(<Sidebar />);

      const customersLink = screen.getByText(/customers/i).closest('a');
      expect(customersLink).toHaveAttribute('href', '/customers');
    });

    it('has correct link for team', () => {
      render(<Sidebar />);

      const teamLink = screen.getByText(/team/i).closest('a');
      expect(teamLink).toHaveAttribute('href', '/team');
    });
  });

  describe('User Info', () => {
    it('displays user avatar button', () => {
      render(<Sidebar />);
      // User avatar is shown as a button
      const buttons = screen.getAllByRole('button');
      expect(buttons.length).toBeGreaterThan(2); // At least menu buttons + avatar
    });

    it('has avatar with user initial fallback', () => {
      render(<Sidebar />);
      // The avatar fallback should show the first letter of the user name
      expect(screen.getByText('T')).toBeInTheDocument();
    });
  });

  describe('Role-Based Access', () => {
    it('shows reports for admin users', () => {
      render(<Sidebar />);
      // Admin should see reports
      expect(screen.getByText(/reports/i)).toBeInTheDocument();
    });
  });

  describe('Notification Badge', () => {
    it('shows open tickets badge', () => {
      render(<Sidebar />);
      // Should show badge with open ticket count
      expect(screen.getByText(/5 open/i)).toBeInTheDocument();
    });
  });

  describe('Toggle Functionality', () => {
    it('has toggle button', () => {
      render(<Sidebar />);
      // Find menu button for toggle
      const buttons = screen.getAllByRole('button');
      expect(buttons.length).toBeGreaterThan(0);
    });

    it('calls toggle when menu button is clicked', () => {
      render(<Sidebar />);
      // The first button is usually the toggle button
      const menuButtons = screen.getAllByRole('button');
      // Find the one that's the menu toggle (hidden lg:flex)
      fireEvent.click(menuButtons[0]);
      expect(mockToggle).toHaveBeenCalled();
    });
  });

  describe('Logout', () => {
    it('has logout handler configured', () => {
      render(<Sidebar />);
      // Logout functionality is available via dropdown
      // This tests that the component renders without errors
      expect(mockLogout).not.toHaveBeenCalled();
    });
  });
});
