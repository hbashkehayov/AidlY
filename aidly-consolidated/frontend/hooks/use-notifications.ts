'use client';

import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

export interface NotificationCounts {
  open_tickets: number;
  unread_messages: number;
  pending_approvals: number;
  overdue_tickets: number;
}

export function useNotificationCounts() {
  return useQuery<NotificationCounts>({
    queryKey: ['notification-counts'],
    queryFn: async () => {
      const response = await api.notifications.counts();
      return response.data;
    },
    refetchInterval: 30000, // Refetch every 30 seconds
    refetchOnWindowFocus: true, // Refetch when window regains focus
    refetchIntervalInBackground: true, // Keep polling when tab not visible (for sound/browser notifications)
    staleTime: 15000, // Consider stale after 15 seconds
    gcTime: 5 * 60 * 1000, // Keep in cache for 5 minutes
  });
}