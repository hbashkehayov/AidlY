import { useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/lib/auth';

/**
 * Hook to play notification sounds and show browser notifications when new notifications arrive
 * Respects user's sound preferences from localStorage
 * Works even when tab is in background
 */
export function useNotificationSound(unreadCount: number) {
  const previousCountRef = useRef<number | null>(null);
  const { user } = useAuth();
  const hasRequestedPermission = useRef(false);

  // Request browser notification permission on first load
  useEffect(() => {
    if (!hasRequestedPermission.current && typeof window !== 'undefined' && 'Notification' in window) {
      hasRequestedPermission.current = true;
      if (Notification.permission === 'default') {
        Notification.requestPermission();
      }
    }
  }, []);

  // Play sound function
  const playSound = useCallback(() => {
    if (!user?.id) return;

    const soundEnabled = localStorage.getItem(`notifications_sound_${user.id}`) !== 'false';
    if (!soundEnabled) return;

    const selectedSound = localStorage.getItem(`notification_sound_type_${user.id}`) || 'ding';
    const soundFile = `/sounds/notification-${selectedSound}.mp3`;

    const audio = new Audio(soundFile);
    audio.volume = 0.5;

    audio.play().catch(() => {
      // Silently fail - browser may block autoplay
    });
  }, [user?.id]);

  // Show browser notification function
  const showBrowserNotification = useCallback((count: number) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    // Check if browser notifications are enabled in user settings
    const browserNotificationsEnabled = localStorage.getItem(`notifications_browser_${user?.id}`) !== 'false';
    if (!browserNotificationsEnabled) return;

    // Only show browser notification when page is not visible (user on different tab)
    if (document.visibilityState === 'hidden') {
      const notification = new Notification('New Notification', {
        body: `You have ${count} new notification${count > 1 ? 's' : ''}`,
        icon: '/favicon.ico',
        tag: 'aidly-notification', // Prevents duplicate notifications
        requireInteraction: false,
      });

      // Close notification after 5 seconds
      setTimeout(() => notification.close(), 5000);

      // Focus window when notification is clicked
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    }
  }, [user?.id]);

  // Play sound and show browser notification when unread count increases
  useEffect(() => {
    // Skip on initial mount
    if (previousCountRef.current === null) {
      previousCountRef.current = unreadCount;
      return;
    }

    // Only proceed if user is logged in
    if (!user?.id) {
      return;
    }

    // Check if count increased (new notifications arrived)
    const newNotificationCount = unreadCount - previousCountRef.current;
    const hasNewNotifications = newNotificationCount > 0;

    if (hasNewNotifications) {
      // Play sound
      playSound();

      // Show browser notification (only when tab is not visible)
      showBrowserNotification(newNotificationCount);
    }

    // Update the previous count
    previousCountRef.current = unreadCount;
  }, [unreadCount, user?.id, playSound, showBrowserNotification]);

  return null;
}
