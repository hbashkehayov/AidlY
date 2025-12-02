import React from 'react';
import { render, screen, fireEvent, waitFor } from '../../test-utils';
import { NotificationBell } from '@/components/notifications/notification-bell';

// Mock next/link
jest.mock('next/link', () => {
  return ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  );
});

// Mock the notification sound hook
jest.mock('@/lib/hooks/use-notification-sound', () => ({
  useNotificationSound: jest.fn(),
}));

// Mock date-fns-tz
jest.mock('date-fns-tz', () => ({
  toZonedTime: jest.fn((date) => date),
}));

// Mock API - must be defined before jest.mock
const mockNotificationsList = jest.fn();
const mockNotificationsStats = jest.fn();
const mockNotificationsMarkAsRead = jest.fn();
const mockNotificationsDelete = jest.fn();

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: {
    notifications: {
      list: (...args: unknown[]) => mockNotificationsList(...args),
      stats: (...args: unknown[]) => mockNotificationsStats(...args),
      markAsRead: (...args: unknown[]) => mockNotificationsMarkAsRead(...args),
      delete: (...args: unknown[]) => mockNotificationsDelete(...args),
    },
  },
}));

const mockNotifications = [
  {
    id: '1',
    type: 'ticket_created',
    channel: 'database',
    notifiable_id: 'user-1',
    notifiable_type: 'User',
    ticket_id: 'ticket-1',
    title: 'New Ticket Created',
    message: 'A new ticket has been created by John Doe',
    status: 'pending',
    priority: 'high',
    read_at: null,
    created_at: '2025-01-01T10:00:00',
  },
  {
    id: '2',
    type: 'ticket_assigned',
    channel: 'database',
    notifiable_id: 'user-1',
    notifiable_type: 'User',
    ticket_id: 'ticket-2',
    title: 'Ticket Assigned',
    message: 'You have been assigned to ticket #123',
    status: 'pending',
    priority: 'normal',
    read_at: '2025-01-01T11:00:00',
    created_at: '2025-01-01T09:00:00',
  },
  {
    id: '3',
    type: 'comment_added',
    channel: 'database',
    notifiable_id: 'user-1',
    notifiable_type: 'User',
    ticket_id: 'ticket-3',
    title: 'New Reply',
    message: 'Client replied to ticket #456',
    status: 'pending',
    priority: 'urgent',
    read_at: null,
    created_at: '2025-01-01T08:00:00',
  },
];

// Convenience object for tests
const mockApi = {
  notifications: {
    list: mockNotificationsList,
    stats: mockNotificationsStats,
    markAsRead: mockNotificationsMarkAsRead,
    delete: mockNotificationsDelete,
  },
};

describe('NotificationBell Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('user', JSON.stringify({ id: 'user-1', role: 'admin' }));

    // Set default mock implementations
    mockApi.notifications.list.mockResolvedValue({
      data: {
        data: mockNotifications,
        meta: { total: 3, unread: 2 },
      },
    });
    mockApi.notifications.stats.mockResolvedValue({
      data: {
        data: { total: 3, unread: 2 },
      },
    });
    mockApi.notifications.markAsRead.mockResolvedValue({ data: { success: true } });
    mockApi.notifications.delete.mockResolvedValue({ data: { success: true } });
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('Rendering', () => {
    it('renders the bell icon', async () => {
      render(<NotificationBell />);

      await waitFor(() => {
        expect(screen.getByRole('button')).toBeInTheDocument();
      });
    });

    it('shows unread count badge when there are unread notifications', async () => {
      render(<NotificationBell />);

      await waitFor(() => {
        const badge = screen.getByText('2');
        expect(badge).toBeInTheDocument();
      });
    });

    it('shows 9+ when unread count exceeds 9', async () => {
      mockApi.notifications.stats.mockResolvedValueOnce({
        data: { data: { total: 15, unread: 12 } },
      });

      render(<NotificationBell />);

      await waitFor(() => {
        expect(screen.getByText('9+')).toBeInTheDocument();
      });
    });

    it('does not show badge when no unread notifications', async () => {
      mockApi.notifications.stats.mockResolvedValueOnce({
        data: { data: { total: 3, unread: 0 } },
      });

      render(<NotificationBell />);

      await waitFor(() => {
        expect(screen.queryByText('0')).not.toBeInTheDocument();
      });
    });
  });

  describe('Dropdown Interaction', () => {
    it('opens dropdown when clicked', async () => {
      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText('Notifications')).toBeInTheDocument();
      });
    });

    it('displays notifications in the dropdown', async () => {
      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText('New Ticket Created')).toBeInTheDocument();
        expect(screen.getByText('Ticket Assigned')).toBeInTheDocument();
        expect(screen.getByText('New Reply')).toBeInTheDocument();
      });
    });

    it('shows empty state when no notifications', async () => {
      mockApi.notifications.list.mockResolvedValueOnce({
        data: { data: [], meta: { total: 0, unread: 0 } },
      });

      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText('No notifications yet')).toBeInTheDocument();
      });
    });

    it('shows loading state initially', async () => {
      // Delay the API response
      mockApi.notifications.list.mockImplementationOnce(
        () => new Promise((resolve) => setTimeout(() => resolve({
          data: { data: [], meta: {} }
        }), 100))
      );

      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      expect(screen.getByText('Loading notifications...')).toBeInTheDocument();
    });
  });

  describe('Notification Display', () => {
    it('highlights unread notifications', async () => {
      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        // The unread notification should have a blue dot indicator
        const unreadIndicators = document.querySelectorAll('.bg-blue-500.rounded-full');
        expect(unreadIndicators.length).toBeGreaterThan(0);
      });
    });

    it('displays notification time', async () => {
      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        // Should display formatted dates
        expect(screen.getByText(/Jan 1, 2025/i)).toBeInTheDocument();
      });
    });

    it('sanitizes notification text with HTML', async () => {
      mockApi.notifications.list.mockResolvedValueOnce({
        data: {
          data: [{
            ...mockNotifications[0],
            title: '<script>alert("xss")</script>Clean Title',
            message: '<b>Bold</b> message with {{variable}}',
          }],
          meta: { total: 1, unread: 1 },
        },
      });

      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText('Clean Title')).toBeInTheDocument();
        expect(screen.getByText('Bold message with')).toBeInTheDocument();
        expect(screen.queryByText('{{variable}}')).not.toBeInTheDocument();
      });
    });
  });

  describe('Actions', () => {
    it('marks notification as read when clicked', async () => {
      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText('New Ticket Created')).toBeInTheDocument();
      });

      // Click on a notification link
      const notificationLink = screen.getByText('New Ticket Created').closest('a');
      if (notificationLink) {
        fireEvent.click(notificationLink);
      }

      await waitFor(() => {
        expect(mockApi.notifications.markAsRead).toHaveBeenCalledWith('1');
      });
    });

    it('deletes notification when delete button is clicked', async () => {
      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText('New Ticket Created')).toBeInTheDocument();
      });

      // Find and click delete button
      const deleteButtons = screen.getAllByTitle('Delete notification');
      fireEvent.click(deleteButtons[0]);

      await waitFor(() => {
        expect(mockApi.notifications.delete).toHaveBeenCalledWith('1');
      });
    });

    it('has clear all button when there are notifications', async () => {
      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText('Clear all')).toBeInTheDocument();
      });
    });

    it('has view all notifications link', async () => {
      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        const viewAllButton = screen.getByText('View all notifications');
        expect(viewAllButton).toBeInTheDocument();
        expect(viewAllButton.closest('a')).toHaveAttribute('href', '/notifications');
      });
    });
  });

  describe('Priority Colors', () => {
    it('applies correct color for urgent priority', async () => {
      mockApi.notifications.list.mockResolvedValueOnce({
        data: {
          data: [{
            ...mockNotifications[0],
            priority: 'urgent',
          }],
          meta: { total: 1, unread: 1 },
        },
      });

      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        const icon = document.querySelector('.text-red-500');
        expect(icon).toBeInTheDocument();
      });
    });

    it('applies correct color for high priority', async () => {
      mockApi.notifications.list.mockResolvedValueOnce({
        data: {
          data: [{
            ...mockNotifications[0],
            priority: 'high',
          }],
          meta: { total: 1, unread: 1 },
        },
      });

      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        const icon = document.querySelector('.text-orange-500');
        expect(icon).toBeInTheDocument();
      });
    });
  });

  describe('Error Handling', () => {
    it('handles API errors gracefully', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      mockApi.notifications.list.mockRejectedValueOnce(new Error('API Error'));
      mockApi.notifications.stats.mockRejectedValueOnce(new Error('API Error'));

      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      // Should not crash
      await waitFor(() => {
        expect(screen.getByText('Notifications')).toBeInTheDocument();
      });

      consoleSpy.mockRestore();
    });

    it('handles delete error gracefully', async () => {
      mockApi.notifications.delete.mockRejectedValueOnce(new Error('Delete failed'));

      render(<NotificationBell />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      await waitFor(() => {
        expect(screen.getByText('New Ticket Created')).toBeInTheDocument();
      });

      const deleteButtons = screen.getAllByTitle('Delete notification');
      fireEvent.click(deleteButtons[0]);

      // Should show error toast (would need toast mock)
      await waitFor(() => {
        expect(mockApi.notifications.delete).toHaveBeenCalled();
      });
    });
  });
});
