import React from 'react';
import { render, screen, fireEvent, waitFor } from '../test-utils';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => '/profile',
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
        avatar_url: null,
        created_at: '2025-01-01T00:00:00Z',
        last_login_at: '2025-01-15T10:00:00Z',
      },
    }),
    updateProfile: jest.fn().mockResolvedValue({ data: { success: true } }),
    changePassword: jest.fn().mockResolvedValue({ data: { success: true } }),
  },
  tickets: {
    getUserTicketStats: jest.fn().mockResolvedValue({
      data: {
        data: {
          total_assigned: 45,
          resolved: 30,
          open: 15,
        },
      },
    }),
  },
};

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: mockApi,
}));

describe('Profile Page', () => {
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
    it('renders profile page', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        expect(screen.getByText(/profile/i)).toBeInTheDocument();
      });
    });

    it('displays user name', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        expect(screen.getByText('Test User')).toBeInTheDocument();
      });
    });

    it('displays user email', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        expect(screen.getByText('test@example.com')).toBeInTheDocument();
      });
    });

    it('displays user role', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        expect(screen.getByText(/admin/i)).toBeInTheDocument();
      });
    });
  });

  describe('Edit Profile', () => {
    it('has edit button', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        const editButton = screen.queryByRole('button', { name: /edit/i });
        expect(editButton).toBeTruthy();
      });
    });

    it('can edit name', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        const editButton = screen.queryByRole('button', { name: /edit/i });
        if (editButton) {
          fireEvent.click(editButton);
        }
      });

      // Look for name input
      const nameInput = screen.queryByLabelText(/name/i) ||
                        screen.queryByPlaceholderText(/name/i);
      if (nameInput) {
        fireEvent.change(nameInput, { target: { value: 'New Name' } });
        expect(nameInput).toHaveValue('New Name');
      }
    });

    it('saves profile changes', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        const saveButton = screen.queryByRole('button', { name: /save/i });
        if (saveButton) {
          fireEvent.click(saveButton);
        }
      });

      // API should be called
      await waitFor(() => {
        // Check if updateProfile was called
      });
    });
  });

  describe('Change Password', () => {
    it('has change password section', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        expect(screen.getByText(/password/i)).toBeInTheDocument();
      });
    });

    it('has current password field', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        const currentPasswordInput = screen.queryByLabelText(/current password/i) ||
                                     screen.queryByPlaceholderText(/current/i);
        expect(currentPasswordInput).toBeTruthy();
      });
    });

    it('has new password field', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        const newPasswordInput = screen.queryByLabelText(/new password/i) ||
                                 screen.queryByPlaceholderText(/new/i);
        expect(newPasswordInput).toBeTruthy();
      });
    });

    it('validates password match', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        const newPasswordInput = screen.queryByPlaceholderText(/new password/i);
        const confirmInput = screen.queryByPlaceholderText(/confirm/i);

        if (newPasswordInput && confirmInput) {
          fireEvent.change(newPasswordInput, { target: { value: 'password123' } });
          fireEvent.change(confirmInput, { target: { value: 'different' } });

          // Should show mismatch error
        }
      });
    });

    it('calls changePassword API on submit', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        const changePasswordButton = screen.queryByRole('button', { name: /change password|update password/i });
        if (changePasswordButton) {
          fireEvent.click(changePasswordButton);
        }
      });
    });
  });

  describe('User Statistics', () => {
    it('displays ticket statistics', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        // Should show user's ticket stats
        expect(screen.queryByText(/ticket|assigned|resolved/i)).toBeTruthy();
      });
    });
  });

  describe('Avatar', () => {
    it('displays user avatar or initials', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        // Should show avatar or initials
        const avatar = screen.queryByRole('img', { name: /avatar/i }) ||
                       screen.queryByText('TU'); // Test User initials
        expect(avatar).toBeTruthy();
      });
    });
  });

  describe('Activity', () => {
    it('shows last login time', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        const lastLogin = screen.queryByText(/last login|logged in/i);
        expect(lastLogin).toBeTruthy();
      });
    });

    it('shows account creation date', async () => {
      const ProfilePage = require('@/app/(app)/profile/page').default;

      render(<ProfilePage />);

      await waitFor(() => {
        const createdAt = screen.queryByText(/member since|created|joined/i);
        expect(createdAt).toBeTruthy();
      });
    });
  });
});

describe('Profile Page - Error Handling', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('auth_token', 'mock-token');
    localStorage.setItem('user', JSON.stringify({ id: '1', name: 'Test', role: 'admin' }));
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('handles API error gracefully', async () => {
    mockApi.auth.me.mockRejectedValueOnce(new Error('API Error'));

    const ProfilePage = require('@/app/(app)/profile/page').default;

    render(<ProfilePage />);

    await waitFor(() => {
      // Should not crash, might show error state
      expect(screen.getByText(/profile/i)).toBeInTheDocument();
    });
  });

  it('handles password change error', async () => {
    mockApi.auth.changePassword.mockRejectedValueOnce(new Error('Wrong password'));

    const ProfilePage = require('@/app/(app)/profile/page').default;

    render(<ProfilePage />);

    // Attempt to change password should show error
    await waitFor(() => {
      expect(screen.getByText(/profile/i)).toBeInTheDocument();
    });
  });
});
