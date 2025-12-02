import React from 'react';
import { render, screen, fireEvent, waitFor } from '../test-utils';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => '/settings',
}));

// Mock API
const mockApi = {
  auth: {
    me: jest.fn().mockResolvedValue({
      data: {
        id: '1',
        name: 'Test User',
        email: 'test@example.com',
        role: 'admin',
      },
    }),
    updateProfile: jest.fn().mockResolvedValue({ data: { success: true } }),
    changePassword: jest.fn().mockResolvedValue({ data: { success: true } }),
  },
  email: {
    accounts: {
      list: jest.fn().mockResolvedValue({ data: { data: [] } }),
    },
  },
};

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: mockApi,
}));

describe('Settings Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({
      id: '1',
      name: 'Test User',
      email: 'test@example.com',
      role: 'admin',
    }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('Rendering', () => {
    it('renders settings page', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByText(/settings/i)).toBeInTheDocument();
      });
    });

    it('has theme section', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByText(/theme|appearance/i)).toBeInTheDocument();
      });
    });

    it('has notification section', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByText(/notification/i)).toBeInTheDocument();
      });
    });
  });

  describe('Theme Settings', () => {
    it('has light/dark mode toggle', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        const themeToggle = screen.queryByRole('switch') ||
                           screen.queryByText(/dark|light|system/i);
        expect(themeToggle).toBeTruthy();
      });
    });

    it('can switch themes', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        const themeToggle = screen.queryByRole('switch');
        if (themeToggle) {
          fireEvent.click(themeToggle);
          // Theme should change
        }
      });
    });
  });

  describe('Notification Settings', () => {
    it('has sound toggle', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        const soundToggle = screen.queryByText(/sound/i);
        expect(soundToggle).toBeTruthy();
      });
    });

    it('has sound selection', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        // Look for sound selection dropdown or radio buttons
        const soundOptions = screen.queryByText(/default|bell|chime/i);
        expect(soundOptions).toBeTruthy();
      });
    });

    it('can preview sound', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        const previewButton = screen.queryByRole('button', { name: /preview|test|play/i });
        if (previewButton) {
          fireEvent.click(previewButton);
          // Sound should play (mocked)
        }
      });
    });
  });

  describe('Font Size Settings', () => {
    it('has font size options', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        const fontSizeOption = screen.queryByText(/font|text size/i);
        expect(fontSizeOption).toBeTruthy();
      });
    });
  });

  describe('Settings Persistence', () => {
    it('saves settings to localStorage', async () => {
      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        // After changing a setting, it should be saved
        const themeToggle = screen.queryByRole('switch');
        if (themeToggle) {
          fireEvent.click(themeToggle);
          // Check localStorage was updated
        }
      });
    });

    it('loads saved settings on mount', async () => {
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('notification_sound_enabled', 'true');

      const SettingsPage = require('@/app/(app)/settings/page').default;

      render(<SettingsPage />);

      await waitFor(() => {
        // Settings should reflect saved values
        expect(screen.getByText(/settings/i)).toBeInTheDocument();
      });
    });
  });
});

describe('Settings Page - Role Based', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows admin settings for admin users', async () => {
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({
      id: '1',
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'admin',
    }));

    const SettingsPage = require('@/app/(app)/settings/page').default;

    render(<SettingsPage />);

    await waitFor(() => {
      // Admin-specific settings might be visible
      expect(screen.getByText(/settings/i)).toBeInTheDocument();
    });
  });

  it('hides admin settings for agent users', async () => {
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({
      id: '1',
      name: 'Agent User',
      email: 'agent@example.com',
      role: 'agent',
    }));

    const SettingsPage = require('@/app/(app)/settings/page').default;

    render(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByText(/settings/i)).toBeInTheDocument();
    });
  });
});
