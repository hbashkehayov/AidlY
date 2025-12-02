import axios, { AxiosInstance, AxiosError } from 'axios';
import { getCurrentUserId, getCurrentUserRole, getAuthenticatedEndpoint } from './utils';

// Consolidated API - All services now point to a single backend
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

// Factory function to create axios instances with auth interceptors
const createApiClient = (baseURL: string): AxiosInstance => {
  const instance = axios.create({
    baseURL,
    headers: { 'Content-Type': 'application/json' },
  });

  // Request interceptor - add auth token
  instance.interceptors.request.use(
    (config) => {
      const token = localStorage.getItem('auth_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  // Response interceptor - handle 401 errors
  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError<{ code?: string; message?: string }>) => {
      if (error.response?.status === 401) {
        const hasToken = localStorage.getItem('auth_token');
        const isAuthEndpoint = error.config?.url?.includes('/auth/');
        const isPublicEndpoint = error.config?.url?.includes('/public/');
        const isLoginEndpoint = error.config?.url?.includes('/login');

        if (hasToken && !isAuthEndpoint && !isPublicEndpoint && !isLoginEndpoint) {
          localStorage.removeItem('auth_token');
          localStorage.removeItem('user');

          // Check if session expired due to inactivity
          const responseData = error.response?.data;
          if (responseData?.code === 'SESSION_INACTIVE') {
            // Store flag to show inactivity message on login page
            sessionStorage.setItem('session_expired_reason', 'inactivity');
          }

          window.location.href = '/login';
        }
      }
      return Promise.reject(error);
    }
  );

  return instance;
};

// Single API client for all endpoints (consolidated backend)
const apiClient = createApiClient(API_BASE_URL);

// Keep these exports for backward compatibility
export const authApi = apiClient;
export const userApi = apiClient;
export const ticketApi = apiClient;
export const clientApi = apiClient;
export const analyticsApi = apiClient;
export const notificationApi = apiClient;
export const emailApi = apiClient;
export const aiApi = apiClient;

// API Methods
export const api = {
  // Auth
  auth: {
    login: (email: string, password: string) => apiClient.post('/login', { email, password }),
    register: (data: any) => apiClient.post('/register', data),
    logout: () => apiClient.post('/logout'),
    me: () => apiClient.get('/me'),
    refresh: () => apiClient.post('/refresh'),
    forgotPassword: (email: string) => apiClient.post('/forgot-password', { email }),
    resetPassword: (token: string, password: string) => apiClient.post('/reset-password', { token, password }),
    updateProfile: (data: { name?: string }) => apiClient.put('/update-profile', data),
    changePassword: (data: { current_password: string; new_password: string; new_password_confirmation: string }) =>
      apiClient.post('/change-password', data),
  },

  // Tickets
  tickets: {
    list: (params?: any) => apiClient.get(getAuthenticatedEndpoint('/tickets'), { params }),
    get: (id: string) => apiClient.get(getAuthenticatedEndpoint(`/tickets/${id}`)),
    create: (data: any) => apiClient.post(getAuthenticatedEndpoint('/tickets'), data),
    update: (id: string, data: any) => apiClient.put(getAuthenticatedEndpoint(`/tickets/${id}`), data),
    delete: (id: string) => apiClient.delete(getAuthenticatedEndpoint(`/tickets/${id}`)),
    stats: () => apiClient.get('/tickets/stats'),
    getUserTicketStats: () => apiClient.get('/stats/users/tickets'),
    getUserTicketStatsById: (userId: string) => apiClient.get(`/stats/users/${userId}/tickets`),
    assign: (id: string, agentId: string) =>
      apiClient.post(getAuthenticatedEndpoint(`/tickets/${id}/assign`), { assigned_agent_id: agentId }),
    claim: (id: string) => apiClient.post(`/tickets/${id}/claim`),
    markViewed: (id: string) => apiClient.post(getAuthenticatedEndpoint(`/tickets/${id}/mark-viewed`)),
    addComment: async (id: string, content: string, isInternal?: boolean, clientEmail?: string, attachments?: File[], visibleToAgents?: string[]) => {
      const endpoint = `/tickets/${id}/comments`;
      const payload: any = { content: content || '', is_internal_note: isInternal || false };

      if (clientEmail) payload.client_email = clientEmail;
      if (visibleToAgents?.length) payload.visible_to_agents = visibleToAgents;

      if (attachments?.length) {
        const attachmentData = await Promise.all(
          attachments.map((file) =>
            new Promise<any>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve({
                filename: file.name,
                content_base64: (reader.result as string).split(',')[1],
                mime_type: file.type,
                size: file.size,
              });
              reader.onerror = reject;
              reader.readAsDataURL(file);
            })
          )
        );
        payload.attachments = attachmentData;
      }

      return apiClient.post(endpoint, payload);
    },
    history: (id: string) => apiClient.get(`/tickets/${id}/history`),
  },

  // Attachments
  attachments: {
    download: (id: string) => {
      const hasToken = !!localStorage.getItem('auth_token');
      const endpoint = hasToken ? `/attachments/${id}/download` : `/public/attachments/${id}/download`;
      return apiClient.get(endpoint, { responseType: 'blob' });
    },
    getTicketAttachments: (ticketId: string) => {
      const hasToken = !!localStorage.getItem('auth_token');
      const endpoint = hasToken ? `/tickets/${ticketId}/attachments` : `/public/tickets/${ticketId}/attachments`;
      return apiClient.get(endpoint);
    },
  },

  // Statistics
  stats: {
    dashboard: () => apiClient.get('/dashboard/stats'),
    trends: (params?: any) => apiClient.get('/dashboard/trends', { params }),
    recent: () => apiClient.get('/stats/recent'),
    slaCompliance: (params?: any) => apiClient.get('/dashboard/sla-compliance', { params }),
    agentPerformance: (params?: any) => apiClient.get('/dashboard/agent-performance', { params }),
    activity: (params?: any) => apiClient.get('/dashboard/activity', { params }),
  },

  // Notifications
  notifications: {
    counts: () => apiClient.get('/stats/notification-counts'),
    list: (params?: any) => {
      const userId = getCurrentUserId();
      const userRole = getCurrentUserRole();
      const processedParams = { ...params, user_role: userRole, notifiable_type: 'user' };

      if (processedParams.unread_only !== undefined) {
        processedParams.unread_only = processedParams.unread_only === true || processedParams.unread_only === 'true' ? 1 : 0;
      }
      if (processedParams.view_all !== undefined) {
        processedParams.view_all = processedParams.view_all === true || processedParams.view_all === 'true' ? 1 : 0;
      }

      if (processedParams.view_all && userRole === 'admin') {
        return apiClient.get('/notifications', { params: processedParams });
      }

      if (!userId) return Promise.reject(new Error('User ID not found'));
      return apiClient.get('/notifications', { params: { notifiable_id: userId, ...processedParams } });
    },
    unread: () => {
      const userId = getCurrentUserId();
      if (!userId) return Promise.reject(new Error('User ID not found'));
      return apiClient.get('/notifications/unread', { params: { user_id: userId } });
    },
    stats: (viewAll?: boolean) => {
      const userId = getCurrentUserId();
      const userRole = getCurrentUserRole();

      if (viewAll && userRole === 'admin') {
        return apiClient.get('/notifications/stats', {
          params: { notifiable_type: 'user', view_all: 1, user_role: userRole }
        });
      }

      if (!userId) return Promise.reject(new Error('User ID not found'));
      return apiClient.get('/notifications/stats', {
        params: { notifiable_id: userId, notifiable_type: 'user', user_role: userRole }
      });
    },
    markAsRead: (id: string) => {
      const userId = getCurrentUserId();
      if (!userId) return Promise.reject(new Error('User ID not found'));
      return apiClient.post(`/notifications/${id}/read`, { notifiable_id: userId, notifiable_type: 'user' });
    },
    markAsUnread: (id: string) => {
      const userId = getCurrentUserId();
      if (!userId) return Promise.reject(new Error('User ID not found'));
      return apiClient.post(`/notifications/${id}/unread`, { notifiable_id: userId, notifiable_type: 'user' });
    },
    markMultipleAsRead: (notificationIds: string[]) => {
      const userId = getCurrentUserId();
      if (!userId) return Promise.reject(new Error('User ID not found'));
      return apiClient.post('/notifications/mark-read', { user_id: userId, notification_ids: notificationIds });
    },
    markAllAsRead: () => {
      const userId = getCurrentUserId();
      if (!userId) return Promise.reject(new Error('User ID not found'));
      return apiClient.post('/notifications/mark-all-read', { user_id: userId });
    },
    delete: (id: string) => {
      const userId = getCurrentUserId();
      if (!userId) return Promise.reject(new Error('User ID not found'));
      return apiClient.delete(`/notifications/${id}`, { params: { user_id: userId } });
    },
    notifyTicketAssigned: (payload: {
      ticket_id: string;
      ticket_number: string;
      subject: string;
      priority: string;
      customer_name: string;
      assigned_to_id: string;
      assigned_to_name: string;
      assigned_to_email: string;
      assigned_by?: string;
    }) => apiClient.post('/webhooks/ticket-assigned', payload),
  },

  // Clients
  clients: {
    list: (params?: any) => apiClient.get('/clients', { params }),
    get: (id: string) => apiClient.get(`/clients/${id}`),
    create: (data: any) => apiClient.post('/clients', data),
    update: (id: string, data: any) => apiClient.put(`/clients/${id}`, data),
    delete: (id: string) => apiClient.delete(`/clients/${id}`),
    tickets: (id: string) => apiClient.get(`/clients/${id}/tickets`),
    merge: (primaryId: string, mergeId: string) => apiClient.post('/clients/merge', { primary_id: primaryId, merge_id: mergeId }),
    notes: {
      list: (clientId: string) => apiClient.get(`/clients/${clientId}/notes`),
      create: (clientId: string, note: string) => apiClient.post(`/clients/${clientId}/notes`, { note }),
      update: (clientId: string, noteId: string, note: string) => apiClient.put(`/clients/${clientId}/notes/${noteId}`, { note }),
      delete: (clientId: string, noteId: string) => apiClient.delete(`/clients/${clientId}/notes/${noteId}`),
      pin: (clientId: string, noteId: string) => apiClient.post(`/clients/${clientId}/notes/${noteId}/pin`),
    },
  },

  // Messages (ticket comments)
  messages: {
    list: (params?: any) => apiClient.get('/comments', { params }),
    get: (id: string) => apiClient.get(`/comments/${id}`),
    create: (data: any) => apiClient.post('/comments', data),
    update: (id: string, data: any) => apiClient.put(`/comments/${id}`, data),
    delete: (id: string) => apiClient.delete(`/comments/${id}`),
    byTicket: (ticketId: string, params?: any) => apiClient.get(`/tickets/${ticketId}/comments`, { params }),
    markRead: (id: string) => apiClient.post(`/public/comments/${id}/read`),
    reply: (ticketId: string, content: string, isInternal?: boolean) =>
      apiClient.post(`/tickets/${ticketId}/comments`, { content, is_internal_note: isInternal || false }),
  },

  // Categories
  categories: {
    list: () => apiClient.get('/categories'),
    tree: () => apiClient.get('/categories/tree'),
    get: (id: string) => apiClient.get(`/categories/${id}`),
    create: (data: any) => apiClient.post('/categories', data),
    update: (id: string, data: any) => apiClient.put(`/categories/${id}`, data),
    delete: (id: string) => apiClient.delete(`/categories/${id}`),
  },

  // Users
  users: {
    list: (params?: any) => apiClient.get('/users', { params }),
    listAssignable: () => apiClient.get('/users/assignable'),
    get: (id: string) => apiClient.get(`/users/${id}`),
    create: (data: any) => apiClient.post('/users', data),
    update: (id: string, data: any) => apiClient.put(`/users/${id}`, data),
    delete: (id: string) => apiClient.delete(`/users/${id}`),
    activate: (id: string) => apiClient.post(`/users/${id}/activate`),
    deactivate: (id: string) => apiClient.post(`/users/${id}/deactivate`),
  },

  // Analytics & Reports
  analytics: {
    dashboard: {
      stats: (params?: any) => apiClient.get('/dashboard/stats', { params }),
      trends: (params?: any) => apiClient.get('/dashboard/trends', { params }),
      activity: (params?: any) => apiClient.get('/dashboard/activity', { params }),
      slaCompliance: (params?: any) => apiClient.get('/dashboard/sla-compliance', { params }),
      agentPerformance: (params?: any) => apiClient.get('/dashboard/agent-performance', { params }),
    },
    agent: {
      queue: (agentId?: string) => apiClient.get('/dashboard/agent-queue', { params: { agent_id: agentId || getCurrentUserId() } }),
      stats: (agentId?: string) => apiClient.get('/dashboard/agent-stats', { params: { agent_id: agentId || getCurrentUserId() } }),
      activity: (agentId?: string, limit?: number) => apiClient.get('/dashboard/agent-activity', { params: { agent_id: agentId || getCurrentUserId(), limit } }),
      productivity: (agentId?: string) => apiClient.get('/dashboard/agent-productivity', { params: { agent_id: agentId || getCurrentUserId() } }),
      replies: (agentId?: string, limit?: number) => apiClient.get('/dashboard/agent-replies', { params: { agent_id: agentId || getCurrentUserId(), limit } }),
    },
    reports: {
      list: (params?: any) => apiClient.get('/reports', { params }),
      get: (id: string) => apiClient.get(`/reports/${id}`),
      create: (data: any) => apiClient.post('/reports', data),
      update: (id: string, data: any) => apiClient.put(`/reports/${id}`, data),
      delete: (id: string) => apiClient.delete(`/reports/${id}`),
      execute: (id: string, params?: any) => apiClient.post(`/reports/${id}/execute`, params),
      schedule: (id: string, scheduleData: any) => apiClient.post(`/reports/${id}/schedule`, scheduleData),
      executions: (id: string) => apiClient.get(`/reports/${id}/executions`),
    },
    exports: {
      reports: async (format: 'excel' | 'pdf', params?: any) =>
        apiClient.post('/exports/reports', { format, ...params }, { responseType: 'blob' }),
      tickets: (params: any) => apiClient.post('/exports/tickets', params),
      agents: (params: any) => apiClient.post('/exports/agents', params),
      custom: (query: string, params?: any) => apiClient.post('/exports/custom', { query, ...params }),
      status: (executionId: string) => apiClient.get(`/exports/${executionId}/status`),
      download: (executionId: string) => `${API_BASE_URL}/exports/${executionId}/download`,
    },
    events: {
      track: (eventData: any) => apiClient.post('/events', eventData),
      trackBatch: (events: any[]) => apiClient.post('/events/batch', { events }),
      types: () => apiClient.get('/events/types'),
      statistics: (params?: any) => apiClient.get('/events/statistics', { params }),
    },
    realtime: {
      currentStats: () => apiClient.get('/realtime/current-stats'),
      activeAgents: () => apiClient.get('/realtime/active-agents'),
      queueStatus: () => apiClient.get('/realtime/queue-status'),
    },
    metrics: {
      ticketMetrics: (params?: any) => apiClient.get('/metrics/ticket-metrics', { params }),
      agentMetrics: (params?: any) => apiClient.get('/metrics/agent-metrics', { params }),
      clientMetrics: (params?: any) => apiClient.get('/metrics/client-metrics', { params }),
    },
  },

  // Email Service
  email: {
    accounts: {
      list: () => apiClient.get('/email/accounts'),
      agentAccounts: () => apiClient.get('/email/accounts/agents'),
      get: (id: string) => apiClient.get(`/email/accounts/${id}`),
      create: (data: any) => apiClient.post('/email/accounts', data),
      update: (id: string, data: any) => apiClient.put(`/email/accounts/${id}`, data),
      updateByUser: (userId: string, data: any) => apiClient.put(`/email/accounts/user/${userId}`, data),
      disableByUser: (userId: string) => apiClient.put(`/email/accounts/user/${userId}/disable`),
      delete: (id: string) => apiClient.delete(`/email/accounts/${id}`),
      testImap: (id: string) => apiClient.post(`/email/accounts/${id}/test-imap`),
      testSmtp: (id: string) => apiClient.post(`/email/accounts/${id}/test-smtp`),
      stats: (id: string) => apiClient.get(`/email/accounts/${id}/stats`),
      fetchEmails: (id: string) => apiClient.post(`/email/accounts/${id}/fetch`),
    },
    templates: {
      list: () => apiClient.get('/email/templates'),
      categories: () => apiClient.get('/email/templates/categories'),
      createDefaults: () => apiClient.post('/email/templates/create-defaults'),
      get: (id: string) => apiClient.get(`/email/templates/${id}`),
      create: (data: any) => apiClient.post('/email/templates', data),
      update: (id: string, data: any) => apiClient.put(`/email/templates/${id}`, data),
      delete: (id: string) => apiClient.delete(`/email/templates/${id}`),
      variables: (id: string) => apiClient.get(`/email/templates/${id}/variables`),
      preview: (id: string, data: any) => apiClient.post(`/email/templates/${id}/preview`, data),
    },
    queue: {
      list: (params?: any) => apiClient.get('/email/queue', { params }),
      stats: () => apiClient.get('/email/queue/stats'),
      get: (id: string) => apiClient.get(`/email/queue/${id}`),
      fetchAll: () => apiClient.post('/email/fetch'),
      processToTickets: () => apiClient.post('/email/process'),
      retry: (id: string) => apiClient.post(`/email/queue/${id}/retry`),
    },
    send: (data: { to: string | string[]; subject: string; body_html: string; body_plain?: string; from_account_id?: string; cc?: string[]; bcc?: string[]; attachments?: any[] }) =>
      apiClient.post('/email/send', data),
    sendTemplate: (data: { template_id: string; to: string | string[]; variables?: any; from_account_id?: string }) =>
      apiClient.post('/email/send-template', data),
    sendTicketNotification: (data: { ticket_id: string; notification_type: string; recipient_email: string }) =>
      apiClient.post('/email/send-notification', data),
    gmail: {
      instructions: () => apiClient.get('/email/gmail/instructions'),
      recommendedSettings: () => apiClient.get('/email/gmail/recommended-settings'),
    },
  },

  // AI Integration (placeholder - not implemented in consolidated backend yet)
  ai: {
    autoWrite: (data: { ticket_id: string; context?: string; tone?: 'professional' | 'friendly' | 'empathetic' | 'formal'; length?: 'short' | 'medium' | 'long' }) =>
      apiClient.post('/ai/auto-write', data),
    categorize: (data: { subject: string; description: string; categories?: string[] }) =>
      apiClient.post('/ai/categorize', data),
    prioritize: (data: { subject: string; description: string }) =>
      apiClient.post('/ai/prioritize', data),
    suggestResponse: (data: { ticket_id: string; ticket: any; context?: any }) =>
      apiClient.post('/ai/suggest-response', data),
    analyzeSentiment: (data: { text: string }) =>
      apiClient.post('/ai/analyze-sentiment', data),
    summarize: (data: { text: string }) =>
      apiClient.post('/ai/summarize', data),
    summarizeTicket: (data: {
      text: string;
      subject?: string;
      ticket_id?: string;
      include_key_points?: boolean;
      include_action_items?: boolean;
      include_sentiment?: boolean;
    }) => apiClient.post('/ai/summarize', data),
  },
};

export default api;
