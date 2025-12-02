/**
 * @jest-environment jsdom
 */
import { renderHook, act } from '@testing-library/react';
import { useAuth } from '@/lib/auth';

// Mock the api module with proper structure
const mockLogin = jest.fn();
const mockLogout = jest.fn();
const mockMe = jest.fn();

jest.mock('@/lib/api', () => ({
  __esModule: true,
  default: {
    auth: {
      login: (...args: any[]) => mockLogin(...args),
      logout: (...args: any[]) => mockLogout(...args),
      me: (...args: any[]) => mockMe(...args),
    },
  },
}));

describe('useAuth', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    jest.clearAllMocks();

    // Reset the store state
    useAuth.setState({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: true,
    });
  });

  describe('initial state', () => {
    it('starts with null user', () => {
      const { result } = renderHook(() => useAuth());
      expect(result.current.user).toBeNull();
    });

    it('starts with null token', () => {
      const { result } = renderHook(() => useAuth());
      expect(result.current.token).toBeNull();
    });

    it('starts as not authenticated', () => {
      const { result } = renderHook(() => useAuth());
      expect(result.current.isAuthenticated).toBe(false);
    });
  });

  describe('login', () => {
    const mockUser = {
      id: '1',
      email: 'test@example.com',
      name: 'Test User',
      role: 'agent',
      is_active: true,
      created_at: '2024-01-01',
    };

    const mockLoginResponse = {
      data: {
        access_token: 'test-token',
        user: mockUser,
      },
    };

    it('sets user and token on successful login', async () => {
      mockLogin.mockResolvedValueOnce(mockLoginResponse);

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.login('test@example.com', 'password');
      });

      expect(result.current.user).toEqual(mockUser);
      expect(result.current.token).toBe('test-token');
      expect(result.current.isAuthenticated).toBe(true);
    });

    it('stores token in localStorage', async () => {
      mockLogin.mockResolvedValueOnce(mockLoginResponse);

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.login('test@example.com', 'password');
      });

      expect(localStorage.setItem).toHaveBeenCalledWith('auth_token', 'test-token');
    });

    it('stores user in localStorage', async () => {
      mockLogin.mockResolvedValueOnce(mockLoginResponse);

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.login('test@example.com', 'password');
      });

      expect(localStorage.setItem).toHaveBeenCalledWith('user', JSON.stringify(mockUser));
    });

    it('throws error on failed login', async () => {
      const error = new Error('Invalid credentials');
      mockLogin.mockRejectedValueOnce(error);

      const { result } = renderHook(() => useAuth());

      await expect(
        act(async () => {
          await result.current.login('test@example.com', 'wrong-password');
        })
      ).rejects.toThrow('Invalid credentials');

      expect(result.current.isAuthenticated).toBe(false);
    });

    it('sets isLoading to false after successful login', async () => {
      mockLogin.mockResolvedValueOnce(mockLoginResponse);

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.login('test@example.com', 'password');
      });

      expect(result.current.isLoading).toBe(false);
    });
  });

  describe('logout', () => {
    beforeEach(() => {
      // Set up authenticated state
      useAuth.setState({
        user: { id: '1', email: 'test@example.com', name: 'Test', role: 'agent', is_active: true, created_at: '2024-01-01' },
        token: 'test-token',
        isAuthenticated: true,
        isLoading: false,
      });
    });

    it('clears user on logout', async () => {
      mockLogout.mockResolvedValueOnce({});

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.logout();
      });

      expect(result.current.user).toBeNull();
    });

    it('clears token on logout', async () => {
      mockLogout.mockResolvedValueOnce({});

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.logout();
      });

      expect(result.current.token).toBeNull();
    });

    it('sets isAuthenticated to false', async () => {
      mockLogout.mockResolvedValueOnce({});

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.logout();
      });

      expect(result.current.isAuthenticated).toBe(false);
    });

    it('removes token from localStorage', async () => {
      mockLogout.mockResolvedValueOnce({});

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.logout();
      });

      expect(localStorage.removeItem).toHaveBeenCalledWith('auth_token');
    });

    it('removes user from localStorage', async () => {
      mockLogout.mockResolvedValueOnce({});

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.logout();
      });

      expect(localStorage.removeItem).toHaveBeenCalledWith('user');
    });

    it('still clears state even if API call fails', async () => {
      mockLogout.mockRejectedValueOnce(new Error('Network error'));

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.logout();
      });

      expect(result.current.user).toBeNull();
      expect(result.current.isAuthenticated).toBe(false);
    });
  });

  describe('checkAuth', () => {
    const mockUser = {
      id: '1',
      email: 'test@example.com',
      name: 'Test User',
      role: 'agent',
      is_active: true,
      created_at: '2024-01-01',
    };

    it('sets not authenticated when no token in localStorage', async () => {
      (localStorage.getItem as jest.Mock).mockReturnValue(null);

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.checkAuth();
      });

      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.isLoading).toBe(false);
    });

    it('validates token and sets user when token exists', async () => {
      (localStorage.getItem as jest.Mock).mockReturnValue('valid-token');
      mockMe.mockResolvedValueOnce({ data: { user: mockUser } });

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.checkAuth();
      });

      expect(result.current.user).toEqual(mockUser);
      expect(result.current.isAuthenticated).toBe(true);
    });

    it('clears auth state when token validation fails', async () => {
      (localStorage.getItem as jest.Mock).mockReturnValue('invalid-token');
      mockMe.mockRejectedValueOnce(new Error('Invalid token'));

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.checkAuth();
      });

      expect(result.current.user).toBeNull();
      expect(result.current.isAuthenticated).toBe(false);
      expect(localStorage.removeItem).toHaveBeenCalledWith('auth_token');
    });
  });

  describe('setUser', () => {
    it('updates user state', () => {
      const { result } = renderHook(() => useAuth());

      const newUser = {
        id: '2',
        email: 'new@example.com',
        name: 'New User',
        role: 'admin',
        is_active: true,
        created_at: '2024-01-01',
      };

      act(() => {
        result.current.setUser(newUser);
      });

      expect(result.current.user).toEqual(newUser);
    });

    it('can set user to null', () => {
      useAuth.setState({
        user: { id: '1', email: 'test@example.com', name: 'Test', role: 'agent', is_active: true, created_at: '2024-01-01' },
      });

      const { result } = renderHook(() => useAuth());

      act(() => {
        result.current.setUser(null);
      });

      expect(result.current.user).toBeNull();
    });
  });

  describe('setToken', () => {
    it('updates token state', () => {
      const { result } = renderHook(() => useAuth());

      act(() => {
        result.current.setToken('new-token');
      });

      expect(result.current.token).toBe('new-token');
    });

    it('can set token to null', () => {
      useAuth.setState({ token: 'old-token' });

      const { result } = renderHook(() => useAuth());

      act(() => {
        result.current.setToken(null);
      });

      expect(result.current.token).toBeNull();
    });
  });
});
