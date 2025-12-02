import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Get current user from localStorage (safe for SSR)
 */
export function getCurrentUser(): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem('user') || '{}');
  } catch {
    return {};
  }
}

/**
 * Get current user ID from localStorage
 */
export function getCurrentUserId(): string | undefined {
  return getCurrentUser()?.id as string | undefined;
}

/**
 * Get current user role from localStorage
 */
export function getCurrentUserRole(): string | undefined {
  return getCurrentUser()?.role as string | undefined;
}

/**
 * Check if user has auth token
 */
export function hasAuthToken(): boolean {
  if (typeof window === 'undefined') return false;
  return !!localStorage.getItem('auth_token');
}

/**
 * Get authenticated endpoint path (adds /public prefix if not authenticated)
 */
export function getAuthenticatedEndpoint(endpoint: string): string {
  if (hasAuthToken()) {
    return endpoint;
  }
  // Convert /tickets to /public/tickets
  return endpoint.replace(/^\//, '/public/');
}
