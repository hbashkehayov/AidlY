/**
 * @jest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { useNotificationSound } from '@/lib/hooks/use-notification-sound';

// Mock useAuth
jest.mock('@/lib/auth', () => ({
  useAuth: jest.fn(() => ({
    user: { id: 'user-123' },
  })),
}));

// Mock Audio
const mockPlay = jest.fn().mockResolvedValue(undefined);
const mockAudio = jest.fn().mockImplementation(() => ({
  play: mockPlay,
  volume: 0.5,
}));

// Store original Audio
const originalAudio = global.Audio;

beforeAll(() => {
  // @ts-ignore
  global.Audio = mockAudio;
});

afterAll(() => {
  global.Audio = originalAudio;
});

describe('useNotificationSound', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  it('does not play sound on initial render', () => {
    renderHook(() => useNotificationSound(5));
    expect(mockPlay).not.toHaveBeenCalled();
  });

  it('plays sound when unread count increases', () => {
    const { rerender } = renderHook(
      ({ count }) => useNotificationSound(count),
      { initialProps: { count: 5 } }
    );

    // Initial render - no sound
    expect(mockPlay).not.toHaveBeenCalled();

    // Increase count - should play sound
    rerender({ count: 7 });
    expect(mockAudio).toHaveBeenCalledWith('/sounds/notification-ding.mp3');
    expect(mockPlay).toHaveBeenCalled();
  });

  it('does not play sound when count decreases', () => {
    const { rerender } = renderHook(
      ({ count }) => useNotificationSound(count),
      { initialProps: { count: 5 } }
    );

    // Decrease count - no sound
    rerender({ count: 3 });
    expect(mockPlay).not.toHaveBeenCalled();
  });

  it('does not play sound when count stays the same', () => {
    const { rerender } = renderHook(
      ({ count }) => useNotificationSound(count),
      { initialProps: { count: 5 } }
    );

    rerender({ count: 5 });
    expect(mockPlay).not.toHaveBeenCalled();
  });

  it('respects sound disabled setting', () => {
    localStorage.setItem('notifications_sound_user-123', 'false');

    const { rerender } = renderHook(
      ({ count }) => useNotificationSound(count),
      { initialProps: { count: 5 } }
    );

    rerender({ count: 10 });
    expect(mockPlay).not.toHaveBeenCalled();
  });

  it('uses custom sound type from localStorage', () => {
    localStorage.setItem('notification_sound_type_user-123', 'chime');

    const { rerender } = renderHook(
      ({ count }) => useNotificationSound(count),
      { initialProps: { count: 5 } }
    );

    rerender({ count: 8 });
    expect(mockAudio).toHaveBeenCalledWith('/sounds/notification-chime.mp3');
  });

  it('uses default ding sound when no custom sound set', () => {
    const { rerender } = renderHook(
      ({ count }) => useNotificationSound(count),
      { initialProps: { count: 5 } }
    );

    rerender({ count: 8 });
    expect(mockAudio).toHaveBeenCalledWith('/sounds/notification-ding.mp3');
  });

  it('returns null', () => {
    const { result } = renderHook(() => useNotificationSound(5));
    expect(result.current).toBeNull();
  });
});

describe('useNotificationSound without user', () => {
  beforeEach(() => {
    // Mock useAuth to return no user
    const { useAuth } = require('@/lib/auth');
    useAuth.mockReturnValue({ user: null });
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Reset mock
    const { useAuth } = require('@/lib/auth');
    useAuth.mockReturnValue({ user: { id: 'user-123' } });
  });

  it('does not play sound when user is not logged in', () => {
    const { rerender } = renderHook(
      ({ count }) => useNotificationSound(count),
      { initialProps: { count: 5 } }
    );

    rerender({ count: 10 });
    expect(mockPlay).not.toHaveBeenCalled();
  });
});
