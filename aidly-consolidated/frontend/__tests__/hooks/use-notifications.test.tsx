/**
 * @jest-environment jsdom
 */
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useNotificationCounts } from '@/hooks/use-notifications';
import React from 'react';

// Mock the API
jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: {
    notifications: {
      counts: jest.fn(),
    },
  },
}));

import api from '@/lib/api';

const mockApi = api as jest.Mocked<typeof api>;

// Create a wrapper with QueryClient
const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
};

describe('useNotificationCounts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fetches notification counts', async () => {
    const mockCounts = {
      open_tickets: 5,
      unread_messages: 3,
      pending_approvals: 2,
      overdue_tickets: 1,
    };

    (mockApi.notifications.counts as jest.Mock).mockResolvedValueOnce({
      data: mockCounts,
    });

    const { result } = renderHook(() => useNotificationCounts(), {
      wrapper: createWrapper(),
    });

    // Initially loading
    expect(result.current.isLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data).toEqual(mockCounts);
    expect(mockApi.notifications.counts).toHaveBeenCalledTimes(1);
  });

  it('handles API errors', async () => {
    (mockApi.notifications.counts as jest.Mock).mockRejectedValueOnce(
      new Error('Network error')
    );

    const { result } = renderHook(() => useNotificationCounts(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.error).toBeDefined();
  });

  it('returns correct data structure', async () => {
    const mockCounts = {
      open_tickets: 10,
      unread_messages: 5,
      pending_approvals: 0,
      overdue_tickets: 2,
    };

    (mockApi.notifications.counts as jest.Mock).mockResolvedValueOnce({
      data: mockCounts,
    });

    const { result } = renderHook(() => useNotificationCounts(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data).toHaveProperty('open_tickets');
    expect(result.current.data).toHaveProperty('unread_messages');
    expect(result.current.data).toHaveProperty('pending_approvals');
    expect(result.current.data).toHaveProperty('overdue_tickets');
  });

  it('returns zero counts correctly', async () => {
    const mockCounts = {
      open_tickets: 0,
      unread_messages: 0,
      pending_approvals: 0,
      overdue_tickets: 0,
    };

    (mockApi.notifications.counts as jest.Mock).mockResolvedValueOnce({
      data: mockCounts,
    });

    const { result } = renderHook(() => useNotificationCounts(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data?.open_tickets).toBe(0);
    expect(result.current.data?.unread_messages).toBe(0);
    expect(result.current.data?.pending_approvals).toBe(0);
    expect(result.current.data?.overdue_tickets).toBe(0);
  });
});
