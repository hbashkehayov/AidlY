/**
 * @jest-environment jsdom
 */

// Mock the utils module before importing api
jest.mock('@/lib/utils', () => ({
  getCurrentUserId: jest.fn(() => 'user-123'),
  getCurrentUserRole: jest.fn(() => 'agent'),
  getAuthenticatedEndpoint: jest.fn((endpoint: string) => {
    const hasToken = !!localStorage.getItem('auth_token');
    return hasToken ? endpoint : `/public${endpoint}`;
  }),
}));

// Reset modules to pick up mocks
beforeEach(() => {
  jest.resetModules();
  localStorage.clear();
});

describe('API Module', () => {
  describe('api client initialization', () => {
    it('exports api object with all namespaces', async () => {
      const { api } = await import('@/lib/api');

      expect(api).toBeDefined();
      expect(api.auth).toBeDefined();
      expect(api.tickets).toBeDefined();
      expect(api.users).toBeDefined();
      expect(api.clients).toBeDefined();
      expect(api.stats).toBeDefined();
      expect(api.notifications).toBeDefined();
      expect(api.ai).toBeDefined();
    });

    it('exports individual API clients for backward compatibility', async () => {
      const { authApi, userApi, ticketApi, clientApi, analyticsApi, notificationApi, aiApi } = await import('@/lib/api');

      expect(authApi).toBeDefined();
      expect(userApi).toBeDefined();
      expect(ticketApi).toBeDefined();
      expect(clientApi).toBeDefined();
      expect(analyticsApi).toBeDefined();
      expect(notificationApi).toBeDefined();
      expect(aiApi).toBeDefined();
    });
  });

  describe('auth namespace', () => {
    it('has login method', async () => {
      const { api } = await import('@/lib/api');
      expect(typeof api.auth.login).toBe('function');
    });

    it('has logout method', async () => {
      const { api } = await import('@/lib/api');
      expect(typeof api.auth.logout).toBe('function');
    });

    it('has me method', async () => {
      const { api } = await import('@/lib/api');
      expect(typeof api.auth.me).toBe('function');
    });

    it('has register method', async () => {
      const { api } = await import('@/lib/api');
      expect(typeof api.auth.register).toBe('function');
    });

    it('has forgotPassword method', async () => {
      const { api } = await import('@/lib/api');
      expect(typeof api.auth.forgotPassword).toBe('function');
    });

    it('has resetPassword method', async () => {
      const { api } = await import('@/lib/api');
      expect(typeof api.auth.resetPassword).toBe('function');
    });

    it('has updateProfile method', async () => {
      const { api } = await import('@/lib/api');
      expect(typeof api.auth.updateProfile).toBe('function');
    });

    it('has changePassword method', async () => {
      const { api } = await import('@/lib/api');
      expect(typeof api.auth.changePassword).toBe('function');
    });
  });

  describe('tickets namespace', () => {
    it('has CRUD methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.tickets.list).toBe('function');
      expect(typeof api.tickets.get).toBe('function');
      expect(typeof api.tickets.create).toBe('function');
      expect(typeof api.tickets.update).toBe('function');
      expect(typeof api.tickets.delete).toBe('function');
    });

    it('has ticket actions', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.tickets.assign).toBe('function');
      expect(typeof api.tickets.claim).toBe('function');
      expect(typeof api.tickets.markViewed).toBe('function');
      expect(typeof api.tickets.addComment).toBe('function');
      expect(typeof api.tickets.history).toBe('function');
    });

    it('has stats methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.tickets.stats).toBe('function');
      expect(typeof api.tickets.getUserTicketStats).toBe('function');
      expect(typeof api.tickets.getUserTicketStatsById).toBe('function');
    });
  });

  describe('users namespace', () => {
    it('has CRUD methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.users.list).toBe('function');
      expect(typeof api.users.get).toBe('function');
      expect(typeof api.users.create).toBe('function');
      expect(typeof api.users.update).toBe('function');
      expect(typeof api.users.delete).toBe('function');
    });

    it('has user management methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.users.activate).toBe('function');
      expect(typeof api.users.deactivate).toBe('function');
      expect(typeof api.users.listAssignable).toBe('function');
    });
  });

  describe('clients namespace', () => {
    it('has CRUD methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.clients.list).toBe('function');
      expect(typeof api.clients.get).toBe('function');
      expect(typeof api.clients.create).toBe('function');
      expect(typeof api.clients.update).toBe('function');
      expect(typeof api.clients.delete).toBe('function');
    });

    it('has client-specific methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.clients.tickets).toBe('function');
      expect(typeof api.clients.merge).toBe('function');
      expect(api.clients.notes).toBeDefined();
    });
  });

  describe('categories namespace', () => {
    it('has CRUD methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.categories.list).toBe('function');
      expect(typeof api.categories.get).toBe('function');
      expect(typeof api.categories.create).toBe('function');
      expect(typeof api.categories.update).toBe('function');
      expect(typeof api.categories.delete).toBe('function');
    });

    it('has tree method', async () => {
      const { api } = await import('@/lib/api');
      expect(typeof api.categories.tree).toBe('function');
    });
  });

  describe('stats namespace', () => {
    it('has dashboard methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.stats.dashboard).toBe('function');
      expect(typeof api.stats.trends).toBe('function');
      expect(typeof api.stats.recent).toBe('function');
      expect(typeof api.stats.slaCompliance).toBe('function');
      expect(typeof api.stats.agentPerformance).toBe('function');
      expect(typeof api.stats.activity).toBe('function');
    });
  });

  describe('notifications namespace', () => {
    it('has notification methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.notifications.counts).toBe('function');
      expect(typeof api.notifications.list).toBe('function');
      expect(typeof api.notifications.unread).toBe('function');
      expect(typeof api.notifications.stats).toBe('function');
      expect(typeof api.notifications.markAsRead).toBe('function');
      expect(typeof api.notifications.markAsUnread).toBe('function');
      expect(typeof api.notifications.markMultipleAsRead).toBe('function');
      expect(typeof api.notifications.delete).toBe('function');
    });
  });

  describe('ai namespace', () => {
    it('has AI methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.ai.summarize).toBe('function');
      expect(typeof api.ai.suggestResponse).toBe('function');
      expect(typeof api.ai.analyzeSentiment).toBe('function');
      expect(typeof api.ai.categorize).toBe('function');
      expect(typeof api.ai.prioritize).toBe('function');
    });
  });

  describe('attachments namespace', () => {
    it('has attachment methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.attachments.download).toBe('function');
      expect(typeof api.attachments.getTicketAttachments).toBe('function');
    });
  });

  describe('messages namespace', () => {
    it('has message CRUD methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.messages.list).toBe('function');
      expect(typeof api.messages.get).toBe('function');
      expect(typeof api.messages.create).toBe('function');
      expect(typeof api.messages.update).toBe('function');
      expect(typeof api.messages.delete).toBe('function');
    });

    it('has message-specific methods', async () => {
      const { api } = await import('@/lib/api');

      expect(typeof api.messages.byTicket).toBe('function');
      expect(typeof api.messages.markRead).toBe('function');
      expect(typeof api.messages.reply).toBe('function');
    });
  });

  describe('analytics namespace', () => {
    it('has dashboard sub-namespace', async () => {
      const { api } = await import('@/lib/api');

      expect(api.analytics.dashboard).toBeDefined();
      expect(typeof api.analytics.dashboard.stats).toBe('function');
      expect(typeof api.analytics.dashboard.trends).toBe('function');
      expect(typeof api.analytics.dashboard.activity).toBe('function');
      expect(typeof api.analytics.dashboard.slaCompliance).toBe('function');
      expect(typeof api.analytics.dashboard.agentPerformance).toBe('function');
    });

    it('has agent sub-namespace', async () => {
      const { api } = await import('@/lib/api');

      expect(api.analytics.agent).toBeDefined();
      expect(typeof api.analytics.agent.queue).toBe('function');
      expect(typeof api.analytics.agent.stats).toBe('function');
      expect(typeof api.analytics.agent.activity).toBe('function');
      expect(typeof api.analytics.agent.productivity).toBe('function');
      expect(typeof api.analytics.agent.replies).toBe('function');
    });

    it('has reports sub-namespace', async () => {
      const { api } = await import('@/lib/api');

      expect(api.analytics.reports).toBeDefined();
      expect(typeof api.analytics.reports.list).toBe('function');
      expect(typeof api.analytics.reports.get).toBe('function');
      expect(typeof api.analytics.reports.create).toBe('function');
      expect(typeof api.analytics.reports.update).toBe('function');
      expect(typeof api.analytics.reports.delete).toBe('function');
      expect(typeof api.analytics.reports.execute).toBe('function');
      expect(typeof api.analytics.reports.schedule).toBe('function');
    });
  });
});
