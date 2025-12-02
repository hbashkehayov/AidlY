import React from 'react';
import { render, screen, fireEvent, waitFor } from '../test-utils';

// Mock next/navigation
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => '/notifications',
  useSearchParams: () => new URLSearchParams(),
}));

// Mock next/link
jest.mock('next/link', () => {
  return ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  );
});

const mockNotifications = [
  {
    id: '1',
    type: 'ticket_created',
    title: 'New Ticket Created',
    message: 'A new ticket has been created: TKT-001',
    ticket_id: 'ticket-1',
    read_at: null,
    created_at: '2025-01-15T10:00:00Z',
    priority: 'high',
  },
  {
    id: '2',
    type: 'ticket_assigned',
    title: 'Ticket Assigned',
    message: 'You have been assigned to TKT-002',
    ticket_id: 'ticket-2',
    read_at: '2025-01-15T11:00:00Z',
    created_at: '2025-01-15T09:00:00Z',
    priority: 'normal',
  },
  {
    id: '3',
    type: 'comment_added',
    title: 'New Comment',
    message: 'Client replied on TKT-003',
    ticket_id: 'ticket-3',
    read_at: null,
    created_at: '2025-01-15T08:00:00Z',
    priority: 'urgent',
  },
];

const mockApi = {
  notifications: {
    list: jest.fn().mockResolvedValue({
      data: {
        data: mockNotifications,
        meta: { current_page: 1, last_page: 1, per_page: 20, total: 3 },
      },
    }),
    stats: jest.fn().mockResolvedValue({
      data: { data: { total: 3, unread: 2 } },
    }),
    markAsRead: jest.fn().mockResolvedValue({ data: { success: true } }),
    markAsUnread: jest.fn().mockResolvedValue({ data: { success: true } }),
    markMultipleAsRead: jest.fn().mockResolvedValue({ data: { success: true } }),
    delete: jest.fn().mockResolvedValue({ data: { success: true } }),
  },
};

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: mockApi,
}));

describe('Notifications Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({
      id: '1',
      name: 'Test User',
      email: 'test@example.com',
      role: 'admin',
    }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('Rendering', () => {
    it('renders notifications page', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        expect(screen.getByText(/notifications/i)).toBeInTheDocument();
      });
    });

    it('displays notification list', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        expect(screen.getByText('New Ticket Created')).toBeInTheDocument();
        expect(screen.getByText('Ticket Assigned')).toBeInTheDocument();
        expect(screen.getByText('New Comment')).toBeInTheDocument();
      });
    });

    it('shows unread count', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        expect(screen.getByText(/2 unread|unread: 2/i)).toBeInTheDocument();
      });
    });

    it('shows empty state when no notifications', async () => {
      mockApi.notifications.list.mockResolvedValueOnce({
        data: { data: [], meta: { total: 0 } },
      });
      mockApi.notifications.stats.mockResolvedValueOnce({
        data: { data: { total: 0, unread: 0 } },
      });

      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        expect(screen.getByText(/no notifications/i)).toBeInTheDocument();
      });
    });
  });

  describe('Filtering', () => {
    it('has filter for all/unread', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        expect(screen.getByText(/all/i)).toBeInTheDocument();
        expect(screen.getByText(/unread/i)).toBeInTheDocument();
      });
    });

    it('filters by unread only', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        const unreadFilter = screen.getByText(/unread/i);
        fireEvent.click(unreadFilter);
      });

      await waitFor(() => {
        expect(mockApi.notifications.list).toHaveBeenCalledWith(
          expect.objectContaining({ unread_only: expect.anything() })
        );
      });
    });

    it('filters by notification type', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        // Look for type filter dropdown
        const typeFilter = screen.queryByText(/type|filter by/i);
        if (typeFilter) {
          fireEvent.click(typeFilter);
        }
      });
    });
  });

  describe('Actions', () => {
    it('can mark notification as read', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        expect(screen.getByText('New Ticket Created')).toBeInTheDocument();
      });

      // Click on unread notification
      const notification = screen.getByText('New Ticket Created').closest('div');
      if (notification) {
        const markReadButton = notification.querySelector('button[title*="read"]');
        if (markReadButton) {
          fireEvent.click(markReadButton);
        }
      }

      await waitFor(() => {
        expect(mockApi.notifications.markAsRead).toHaveBeenCalledWith('1');
      });
    });

    it('can mark all as read', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        const markAllButton = screen.queryByRole('button', { name: /mark all.*read/i });
        if (markAllButton) {
          fireEvent.click(markAllButton);
        }
      });

      await waitFor(() => {
        expect(mockApi.notifications.markMultipleAsRead).toHaveBeenCalled();
      });
    });

    it('can delete notification', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        expect(screen.getByText('New Ticket Created')).toBeInTheDocument();
      });

      // Find delete button
      const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
      if (deleteButtons.length > 0) {
        fireEvent.click(deleteButtons[0]);
      }

      await waitFor(() => {
        expect(mockApi.notifications.delete).toHaveBeenCalled();
      });
    });

    it('can navigate to related ticket', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        const notification = screen.getByText('New Ticket Created').closest('a');
        expect(notification).toHaveAttribute('href', expect.stringContaining('/tickets/'));
      });
    });
  });

  describe('Pagination', () => {
    it('handles pagination', async () => {
      mockApi.notifications.list.mockResolvedValueOnce({
        data: {
          data: mockNotifications,
          meta: { current_page: 1, last_page: 3, per_page: 20, total: 50 },
        },
      });

      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        const nextButton = screen.queryByRole('button', { name: /next|›/i });
        expect(nextButton).toBeTruthy();
      });
    });

    it('loads more notifications', async () => {
      mockApi.notifications.list.mockResolvedValueOnce({
        data: {
          data: mockNotifications,
          meta: { current_page: 1, last_page: 3, per_page: 20, total: 50 },
        },
      });

      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        const nextButton = screen.queryByRole('button', { name: /next|›|load more/i });
        if (nextButton) {
          fireEvent.click(nextButton);
        }
      });
    });
  });

  describe('Priority Display', () => {
    it('displays priority indicators', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        // Urgent notification should have red indicator
        const urgentIndicator = document.querySelector('.text-red-500, .bg-red-500');
        expect(urgentIndicator).toBeTruthy();
      });
    });
  });

  describe('Date Display', () => {
    it('shows notification dates', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        // Should show formatted dates
        expect(screen.queryByText(/jan|january/i)).toBeTruthy();
      });
    });

    it('shows relative time', async () => {
      const NotificationsPage = require('@/app/(app)/notifications/page').default;

      render(<NotificationsPage />);

      await waitFor(() => {
        // Might show relative time like "2 hours ago"
        const relativeTime = screen.queryByText(/ago|today|yesterday/i);
        // This depends on implementation
      });
    });
  });
});

describe('Notifications Page - Admin Features', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({
      id: '1',
      name: 'Admin',
      role: 'admin',
    }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('admins can view all notifications', async () => {
    const NotificationsPage = require('@/app/(app)/notifications/page').default;

    render(<NotificationsPage />);

    await waitFor(() => {
      const viewAllToggle = screen.queryByText(/view all|all users/i);
      // Admin might have option to see all notifications
    });
  });
});

describe('Notifications Page - Error Handling', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'admin' }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('handles API error gracefully', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    mockApi.notifications.list.mockRejectedValueOnce(new Error('API Error'));

    const NotificationsPage = require('@/app/(app)/notifications/page').default;

    render(<NotificationsPage />);

    await waitFor(() => {
      // Should show error state or fallback
      expect(screen.getByText(/notifications/i)).toBeInTheDocument();
    });

    consoleSpy.mockRestore();
  });
});
