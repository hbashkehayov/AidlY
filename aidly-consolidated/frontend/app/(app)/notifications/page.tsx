'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, Trash2, Ticket, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import api from '@/lib/api';
import { format } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';
import Link from 'next/link';

interface Notification {
  id: string;
  type: string;
  ticket_id?: string;
  title: string;
  message: string;
  action_url?: string;
  read_at?: string;
  created_at: string;
}

const getNotificationIcon = (type: string) => {
  if (type.includes('ticket')) return Ticket;
  if (type.includes('comment') || type.includes('reply')) return MessageSquare;
  return Bell;
};

const sanitizeNotificationText = (text: string): string => {
  if (!text) return 'No message';
  let sanitized = text.replace(/<[^>]*>/g, '');
  sanitized = sanitized.replace(/\{\{?[^}]+\}\}?/g, '');
  sanitized = sanitized.replace(/\s+/g, ' ').trim();
  return sanitized || 'New notification';
};

const formatLocalTime = (utcTimestamp: string): string => {
  try {
    const utcDate = new Date(utcTimestamp + 'Z');
    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const localDate = toZonedTime(utcDate, userTimezone);
    return format(localDate, 'MMM d • h:mm a');
  } catch {
    return 'Invalid date';
  }
};

export default function NotificationsPage() {
  const queryClient = useQueryClient();

  const { data: notificationsData, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const response = await api.notifications.list({ limit: 100 });
      return response.data;
    },
    refetchInterval: 30000,
  });

  const notifications: Notification[] = notificationsData?.data || [];

  const deleteNotificationMutation = useMutation({
    mutationFn: (notificationId: string) => api.notifications.delete(notificationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notification-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-preview'] });
    },
    onError: () => {
      toast.error('Failed to delete notification');
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: async () => {
      const deletePromises = notifications.map(n => api.notifications.delete(n.id));
      return Promise.all(deletePromises);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notification-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-preview'] });
    },
    onError: () => {
      toast.error('Failed to clear notifications');
    },
  });

  const markAsReadMutation = useMutation({
    mutationFn: (notificationId: string) => api.notifications.markAsRead(notificationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notification-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-preview'] });
    },
  });

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.read_at) {
      markAsReadMutation.mutate(notification.id);
    }
  };

  const handleDelete = (e: React.MouseEvent, notificationId: string) => {
    e.preventDefault();
    e.stopPropagation();
    deleteNotificationMutation.mutate(notificationId);
  };

  const handleClearAll = () => {
    if (confirm('Clear all notifications?')) {
      clearAllMutation.mutate();
    }
  };

  return (
    <div className="container max-w-3xl mx-auto py-8 px-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">Notifications</h1>
        {notifications.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClearAll}
            disabled={clearAllMutation.isPending}
            className="text-muted-foreground hover:text-destructive"
          >
            Clear all
          </Button>
        )}
      </div>

      {/* Notifications List */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">
          Loading...
        </div>
      ) : notifications.length === 0 ? (
        <div className="text-center py-16">
          <Bell className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
          <p className="text-muted-foreground">No notifications</p>
        </div>
      ) : (
        <div className="divide-y rounded-lg border bg-card">
          {notifications.map((notification) => {
            const Icon = getNotificationIcon(notification.type);
            const isUnread = !notification.read_at;
            const href = notification.action_url || (notification.ticket_id ? `/tickets/${notification.ticket_id}` : '#');

            return (
              <Link
                key={notification.id}
                href={href}
                onClick={() => handleNotificationClick(notification)}
                className={cn(
                  "flex items-start gap-3 p-4 hover:bg-accent/50 transition-colors",
                  isUnread && "bg-blue-50/50 dark:bg-blue-950/20"
                )}
              >
                <div className="flex-shrink-0 mt-0.5 text-muted-foreground">
                  <Icon className="h-5 w-5" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className={cn(
                      "text-sm",
                      isUnread ? "font-medium" : "text-muted-foreground"
                    )}>
                      {sanitizeNotificationText(notification.title)}
                    </p>
                    {isUnread && (
                      <div className="h-2 w-2 bg-blue-500 rounded-full flex-shrink-0 mt-1.5" />
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-1 mt-0.5">
                    {sanitizeNotificationText(notification.message)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatLocalTime(notification.created_at)}
                  </p>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="flex-shrink-0 h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                  onClick={(e) => handleDelete(e, notification.id)}
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
