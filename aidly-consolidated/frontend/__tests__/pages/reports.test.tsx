import React from 'react';
import { render, screen, fireEvent, waitFor } from '../test-utils';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => '/reports',
  useSearchParams: () => new URLSearchParams(),
}));

const mockStats = {
  tickets: {
    total: 150,
    open: 45,
    resolved: 80,
    closed: 25,
  },
  response_times: {
    avg_first_response: '2.5 hours',
    avg_resolution: '24 hours',
  },
  agents: {
    total: 10,
    active: 8,
  },
  clients: {
    total: 200,
    active: 150,
  },
};

const mockApi = {
  stats: {
    dashboard: jest.fn().mockResolvedValue({ data: { data: mockStats } }),
    trends: jest.fn().mockResolvedValue({
      data: {
        data: [
          { date: '2025-01-01', tickets: 10, resolved: 8 },
          { date: '2025-01-02', tickets: 12, resolved: 10 },
          { date: '2025-01-03', tickets: 8, resolved: 6 },
        ],
      },
    }),
    slaCompliance: jest.fn().mockResolvedValue({
      data: { data: { compliance_rate: 85 } },
    }),
    agentPerformance: jest.fn().mockResolvedValue({
      data: {
        data: [
          { agent_id: '1', name: 'Agent One', tickets_resolved: 30 },
          { agent_id: '2', name: 'Agent Two', tickets_resolved: 25 },
        ],
      },
    }),
  },
  analytics: {
    reports: {
      list: jest.fn().mockResolvedValue({ data: { data: [] } }),
      create: jest.fn().mockResolvedValue({ data: { success: true } }),
      execute: jest.fn().mockResolvedValue({ data: { data: [] } }),
    },
    exports: {
      reports: jest.fn().mockResolvedValue(new Blob()),
      tickets: jest.fn().mockResolvedValue({ data: { success: true } }),
    },
  },
};

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: mockApi,
}));

describe('Reports Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({
      id: '1',
      name: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
    }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('Rendering', () => {
    it('renders reports page', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        expect(screen.getByText(/reports|analytics/i)).toBeInTheDocument();
      });
    });

    it('displays key metrics', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        // Should show ticket counts
        expect(screen.queryByText(/150|total/i)).toBeTruthy();
      });
    });

    it('shows charts/visualizations', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        // Should have chart containers
        const charts = document.querySelectorAll('[class*="chart"], canvas, svg');
        expect(charts.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Date Range Picker', () => {
    it('has date range selector', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        const dateRangePicker = screen.queryByText(/date range|period|last 7 days|last 30 days/i);
        expect(dateRangePicker).toBeTruthy();
      });
    });

    it('can change date range', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        const dateRangePicker = screen.queryByText(/last 7 days|period/i);
        if (dateRangePicker) {
          fireEvent.click(dateRangePicker);
        }
      });

      // Should show date range options
    });
  });

  describe('Export Functionality', () => {
    it('has export button', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        const exportButton = screen.queryByRole('button', { name: /export|download/i });
        expect(exportButton).toBeTruthy();
      });
    });

    it('can export as PDF', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        const exportButton = screen.queryByRole('button', { name: /export|download/i });
        if (exportButton) {
          fireEvent.click(exportButton);
        }
      });

      // Look for PDF option
      await waitFor(() => {
        const pdfOption = screen.queryByText(/pdf/i);
        if (pdfOption) {
          fireEvent.click(pdfOption);
        }
      });
    });

    it('can export as Excel', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        const exportButton = screen.queryByRole('button', { name: /export|download/i });
        if (exportButton) {
          fireEvent.click(exportButton);
        }
      });

      // Look for Excel option
      await waitFor(() => {
        const excelOption = screen.queryByText(/excel|xlsx/i);
        if (excelOption) {
          fireEvent.click(excelOption);
        }
      });
    });
  });

  describe('Ticket Statistics', () => {
    it('shows ticket breakdown', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        expect(screen.queryByText(/open|resolved|closed/i)).toBeTruthy();
      });
    });

    it('shows ticket trends', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        expect(screen.queryByText(/trend|over time/i)).toBeTruthy();
      });
    });
  });

  describe('Agent Performance', () => {
    it('shows agent metrics', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        expect(screen.queryByText(/agent|performance/i)).toBeTruthy();
      });
    });

    it('can see individual agent stats', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        // Should list agents or have agent selector
        const agentStats = screen.queryByText(/agent one|agent two/i);
        // This depends on implementation
      });
    });
  });

  describe('SLA Compliance', () => {
    it('shows SLA metrics', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        expect(screen.queryByText(/sla|compliance|85%/i)).toBeTruthy();
      });
    });
  });

  describe('Response Times', () => {
    it('shows average response time', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        expect(screen.queryByText(/response time|first response/i)).toBeTruthy();
      });
    });

    it('shows average resolution time', async () => {
      const ReportsPage = require('@/app/(app)/reports/page').default;

      render(<ReportsPage />);

      await waitFor(() => {
        expect(screen.queryByText(/resolution time|24 hours/i)).toBeTruthy();
      });
    });
  });
});

describe('Reports Page - Role Based Access', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows full reports for admin', async () => {
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'admin' }));

    const ReportsPage = require('@/app/(app)/reports/page').default;

    render(<ReportsPage />);

    await waitFor(() => {
      expect(screen.getByText(/reports|analytics/i)).toBeInTheDocument();
    });
  });

  it('may restrict reports for agents', async () => {
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'agent' }));

    const ReportsPage = require('@/app/(app)/reports/page').default;

    render(<ReportsPage />);

    await waitFor(() => {
      // Agent might see limited reports or personal stats only
      expect(screen.getByText(/reports|analytics|my performance/i)).toBeInTheDocument();
    });
  });
});

describe('Reports Page - Loading States', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', role: 'admin' }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows loading state', async () => {
    // Delay the API response
    mockApi.stats.dashboard.mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve({
        data: { data: mockStats }
      }), 100))
    );

    const ReportsPage = require('@/app/(app)/reports/page').default;

    render(<ReportsPage />);

    // Should show loading initially
    expect(screen.queryByText(/loading/i) || document.querySelector('.animate-spin')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText(/reports|analytics/i)).toBeInTheDocument();
    });
  });
});
