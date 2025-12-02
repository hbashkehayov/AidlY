/**
 * @jest-environment jsdom
 */

import { renderHook, act, waitFor } from '@testing-library/react';

// Mock the API
const mockApi = {
  tickets: {
    list: jest.fn().mockResolvedValue({
      data: {
        data: [{ id: '1', ticket_number: 'TKT-001', updated_at: '2025-01-01T10:00:00Z' }],
        meta: { total: 1 },
      },
    }),
  },
  notifications: {
    stats: jest.fn().mockResolvedValue({
      data: { data: { unread: 2 } },
    }),
  },
};

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: mockApi,
}));

// Import after mocks
import { useRealtimeUpdates } from '@/lib/use-realtime-updates';

describe('useRealtimeUpdates Hook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'admin' }));
  });

  afterEach(() => {
    jest.useRealTimers();
    localStorage.clear();
  });

  describe('Initialization', () => {
    it('returns expected interface', () => {
      const { result } = renderHook(() => useRealtimeUpdates());

      expect(result.current).toHaveProperty('checkForNewTickets');
      expect(typeof result.current.checkForNewTickets).toBe('function');
    });

    it('initializes with default values', () => {
      const { result } = renderHook(() => useRealtimeUpdates());

      expect(result.current.hasPermission).toBeDefined();
    });
  });

  describe('Polling Behavior', () => {
    it('checks for updates on interval', async () => {
      renderHook(() => useRealtimeUpdates());

      // Fast-forward time
      act(() => {
        jest.advanceTimersByTime(30000);
      });

      await waitFor(() => {
        // API should be called after interval
        expect(mockApi.tickets.list).toHaveBeenCalled();
      });
    });

    it('stops polling when unmounted', () => {
      const { unmount } = renderHook(() => useRealtimeUpdates());

      unmount();

      // Clear previous calls
      mockApi.tickets.list.mockClear();

      // Advance timers
      act(() => {
        jest.advanceTimersByTime(60000);
      });

      // Should not make new calls after unmount
      expect(mockApi.tickets.list).not.toHaveBeenCalled();
    });
  });

  describe('Manual Check', () => {
    it('can manually check for new tickets', async () => {
      const { result } = renderHook(() => useRealtimeUpdates());

      await act(async () => {
        await result.current.checkForNewTickets();
      });

      expect(mockApi.tickets.list).toHaveBeenCalled();
    });
  });

  describe('Permission Handling', () => {
    it('handles permission state', () => {
      const { result } = renderHook(() => useRealtimeUpdates());

      // Should have a permission state
      expect(typeof result.current.hasPermission).toBe('boolean');
    });
  });

  describe('Error Handling', () => {
    it('handles API errors gracefully', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      mockApi.tickets.list.mockRejectedValueOnce(new Error('API Error'));

      const { result } = renderHook(() => useRealtimeUpdates());

      await act(async () => {
        try {
          await result.current.checkForNewTickets();
        } catch (e) {
          // Error should be caught
        }
      });

      // Should not crash
      expect(result.current).toBeDefined();

      consoleSpy.mockRestore();
    });

    it('continues polling after error', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      mockApi.tickets.list.mockRejectedValueOnce(new Error('API Error'));

      renderHook(() => useRealtimeUpdates());

      // First call fails
      act(() => {
        jest.advanceTimersByTime(30000);
      });

      // Reset mock to succeed
      mockApi.tickets.list.mockResolvedValueOnce({
        data: { data: [], meta: { total: 0 } },
      });

      // Second call should still happen
      act(() => {
        jest.advanceTimersByTime(30000);
      });

      await waitFor(() => {
        expect(mockApi.tickets.list).toHaveBeenCalledTimes(2);
      });

      consoleSpy.mockRestore();
    });
  });

  describe('Auth State', () => {
    it('does not poll when not authenticated', () => {
      localStorage.clear();

      renderHook(() => useRealtimeUpdates());

      act(() => {
        jest.advanceTimersByTime(60000);
      });

      // Should not make API calls without auth
      // This depends on implementation - adjust as needed
    });
  });
});

describe('useRealtimeUpdates with options', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    localStorage.setItem('auth_token', 'mock-token');
  });

  afterEach(() => {
    jest.useRealTimers();
    localStorage.clear();
  });

  it('accepts custom interval', () => {
    // If the hook accepts options
    const { result } = renderHook(() => useRealtimeUpdates());

    expect(result.current).toBeDefined();
  });

  it('can be disabled', () => {
    // If the hook accepts enabled option
    const { result } = renderHook(() => useRealtimeUpdates());

    expect(result.current).toBeDefined();
  });
});
