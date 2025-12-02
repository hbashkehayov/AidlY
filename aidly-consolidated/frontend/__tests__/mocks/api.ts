import { mockUser, mockTicket, mockClient, mockDashboardStats, mockNotification, mockComment } from '../test-utils';

// Mock API responses
export const mockApiResponses = {
  // Auth
  login: {
    success: true,
    user: mockUser(),
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    token_type: 'Bearer',
    expires_in: 3600,
  },
  register: {
    success: true,
    user: mockUser(),
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
  },
  me: {
    success: true,
    user: mockUser(),
  },
  logout: {
    success: true,
    message: 'Logged out successfully',
  },

  // Tickets
  ticketsList: {
    success: true,
    data: [
      mockTicket({ id: '1', ticket_number: 'TKT-001', subject: 'First Ticket' }),
      mockTicket({ id: '2', ticket_number: 'TKT-002', subject: 'Second Ticket', status: 'pending' }),
      mockTicket({ id: '3', ticket_number: 'TKT-003', subject: 'Third Ticket', status: 'resolved' }),
    ],
    meta: {
      current_page: 1,
      last_page: 1,
      per_page: 10,
      total: 3,
    },
  },
  ticketDetail: {
    success: true,
    data: mockTicket(),
  },
  ticketCreate: {
    success: true,
    data: mockTicket({ id: '4', ticket_number: 'TKT-004' }),
    message: 'Ticket created successfully',
  },
  ticketUpdate: {
    success: true,
    data: mockTicket(),
    message: 'Ticket updated successfully',
  },
  ticketStats: {
    success: true,
    data: {
      total: 150,
      open: 45,
      pending: 30,
      resolved: 60,
      closed: 15,
    },
  },

  // Clients
  clientsList: {
    success: true,
    data: [
      mockClient({ id: '1', name: 'Client One' }),
      mockClient({ id: '2', name: 'Client Two' }),
    ],
    meta: {
      current_page: 1,
      last_page: 1,
      per_page: 10,
      total: 2,
    },
  },
  clientDetail: {
    success: true,
    data: mockClient(),
  },

  // Users
  usersList: {
    success: true,
    data: [
      mockUser({ id: '1', name: 'Admin User', role: 'admin' }),
      mockUser({ id: '2', name: 'Agent User', role: 'agent' }),
    ],
    meta: {
      current_page: 1,
      last_page: 1,
      per_page: 10,
      total: 2,
    },
  },
  userDetail: {
    success: true,
    data: mockUser(),
  },

  // Notifications
  notificationsList: {
    success: true,
    data: [
      mockNotification({ id: '1', type: 'ticket_created' }),
      mockNotification({ id: '2', type: 'ticket_assigned', read_at: '2025-01-01T00:00:00Z' }),
    ],
  },
  notificationStats: {
    success: true,
    data: {
      total: 10,
      unread: 5,
    },
  },
  notificationCounts: {
    success: true,
    data: {
      unread_count: 5,
      open_tickets: 10,
    },
  },

  // Dashboard
  dashboardStats: {
    success: true,
    data: mockDashboardStats(),
  },
  dashboardTrends: {
    success: true,
    data: [
      { date: '2025-01-01', total: 10, resolved: 5, open: 5 },
      { date: '2025-01-02', total: 12, resolved: 6, open: 6 },
      { date: '2025-01-03', total: 8, resolved: 4, open: 4 },
    ],
  },

  // Comments
  commentsList: {
    success: true,
    data: [
      mockComment({ id: '1', content: 'First comment' }),
      mockComment({ id: '2', content: 'Second comment', is_internal_note: true }),
    ],
  },
};

// Mock API module
export const createMockApi = () => ({
  auth: {
    login: jest.fn().mockResolvedValue({ data: mockApiResponses.login }),
    register: jest.fn().mockResolvedValue({ data: mockApiResponses.register }),
    logout: jest.fn().mockResolvedValue({ data: mockApiResponses.logout }),
    me: jest.fn().mockResolvedValue({ data: mockApiResponses.me }),
    refresh: jest.fn().mockResolvedValue({ data: mockApiResponses.login }),
    forgotPassword: jest.fn().mockResolvedValue({ data: { success: true } }),
    resetPassword: jest.fn().mockResolvedValue({ data: { success: true } }),
    updateProfile: jest.fn().mockResolvedValue({ data: mockApiResponses.me }),
    changePassword: jest.fn().mockResolvedValue({ data: { success: true } }),
  },
  tickets: {
    list: jest.fn().mockResolvedValue({ data: mockApiResponses.ticketsList }),
    get: jest.fn().mockResolvedValue({ data: mockApiResponses.ticketDetail }),
    create: jest.fn().mockResolvedValue({ data: mockApiResponses.ticketCreate }),
    update: jest.fn().mockResolvedValue({ data: mockApiResponses.ticketUpdate }),
    delete: jest.fn().mockResolvedValue({ data: { success: true } }),
    stats: jest.fn().mockResolvedValue({ data: mockApiResponses.ticketStats }),
    assign: jest.fn().mockResolvedValue({ data: { success: true } }),
    claim: jest.fn().mockResolvedValue({ data: { success: true } }),
    markViewed: jest.fn().mockResolvedValue({ data: { success: true } }),
    addComment: jest.fn().mockResolvedValue({ data: { success: true } }),
    history: jest.fn().mockResolvedValue({ data: { data: [] } }),
  },
  clients: {
    list: jest.fn().mockResolvedValue({ data: mockApiResponses.clientsList }),
    get: jest.fn().mockResolvedValue({ data: mockApiResponses.clientDetail }),
    create: jest.fn().mockResolvedValue({ data: { success: true, data: mockClient() } }),
    update: jest.fn().mockResolvedValue({ data: { success: true } }),
    delete: jest.fn().mockResolvedValue({ data: { success: true } }),
    tickets: jest.fn().mockResolvedValue({ data: mockApiResponses.ticketsList }),
    merge: jest.fn().mockResolvedValue({ data: { success: true } }),
    notes: {
      list: jest.fn().mockResolvedValue({ data: { data: [] } }),
      create: jest.fn().mockResolvedValue({ data: { success: true } }),
      update: jest.fn().mockResolvedValue({ data: { success: true } }),
      delete: jest.fn().mockResolvedValue({ data: { success: true } }),
      pin: jest.fn().mockResolvedValue({ data: { success: true } }),
    },
  },
  users: {
    list: jest.fn().mockResolvedValue({ data: mockApiResponses.usersList }),
    get: jest.fn().mockResolvedValue({ data: mockApiResponses.userDetail }),
    create: jest.fn().mockResolvedValue({ data: { success: true, data: mockUser() } }),
    update: jest.fn().mockResolvedValue({ data: { success: true } }),
    delete: jest.fn().mockResolvedValue({ data: { success: true } }),
    assignable: jest.fn().mockResolvedValue({ data: mockApiResponses.usersList }),
  },
  notifications: {
    list: jest.fn().mockResolvedValue({ data: mockApiResponses.notificationsList }),
    stats: jest.fn().mockResolvedValue({ data: mockApiResponses.notificationStats }),
    counts: jest.fn().mockResolvedValue({ data: mockApiResponses.notificationCounts }),
    markAsRead: jest.fn().mockResolvedValue({ data: { success: true } }),
    markAsUnread: jest.fn().mockResolvedValue({ data: { success: true } }),
    markMultipleAsRead: jest.fn().mockResolvedValue({ data: { success: true } }),
    delete: jest.fn().mockResolvedValue({ data: { success: true } }),
    unread: jest.fn().mockResolvedValue({ data: { data: [] } }),
  },
  stats: {
    dashboard: jest.fn().mockResolvedValue({ data: mockApiResponses.dashboardStats }),
    trends: jest.fn().mockResolvedValue({ data: mockApiResponses.dashboardTrends }),
    recent: jest.fn().mockResolvedValue({ data: { data: [] } }),
    slaCompliance: jest.fn().mockResolvedValue({ data: { data: {} } }),
    agentPerformance: jest.fn().mockResolvedValue({ data: { data: [] } }),
    activity: jest.fn().mockResolvedValue({ data: { data: [] } }),
  },
  analytics: {
    dashboard: {
      stats: jest.fn().mockResolvedValue({ data: mockApiResponses.dashboardStats }),
      trends: jest.fn().mockResolvedValue({ data: mockApiResponses.dashboardTrends }),
    },
    agent: {
      queue: jest.fn().mockResolvedValue({ data: { data: [] } }),
      stats: jest.fn().mockResolvedValue({ data: { data: {} } }),
      replies: jest.fn().mockResolvedValue({ data: { data: [] } }),
      productivity: jest.fn().mockResolvedValue({ data: { data: {} } }),
    },
  },
  messages: {
    list: jest.fn().mockResolvedValue({ data: mockApiResponses.commentsList }),
    byTicket: jest.fn().mockResolvedValue({ data: mockApiResponses.commentsList }),
    create: jest.fn().mockResolvedValue({ data: { success: true } }),
    markRead: jest.fn().mockResolvedValue({ data: { success: true } }),
  },
  attachments: {
    download: jest.fn().mockResolvedValue({ data: new Blob() }),
    getTicketAttachments: jest.fn().mockResolvedValue({ data: { data: [] } }),
  },
  ai: {
    summarize: jest.fn().mockResolvedValue({ data: { data: { summary: 'Test summary' } } }),
    categorize: jest.fn().mockResolvedValue({ data: { data: { category: 'support' } } }),
    prioritize: jest.fn().mockResolvedValue({ data: { data: { priority: 'medium' } } }),
    sentiment: jest.fn().mockResolvedValue({ data: { data: { sentiment: 'neutral' } } }),
    suggest: jest.fn().mockResolvedValue({ data: { data: { suggestion: 'Test suggestion' } } }),
  },
});

// Default mock
const mockApi = createMockApi();
export default mockApi;
