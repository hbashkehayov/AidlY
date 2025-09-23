import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Get a consistent avatar URL for a user
 * Falls back to Vercel avatar service if no avatar_url is provided
 */
export function getAvatarUrl(avatar_url?: string | null, email?: string): string {
  if (avatar_url) {
    return avatar_url
  }

  if (email) {
    return `https://avatar.vercel.sh/${email}`
  }

  // Final fallback
  return `https://avatar.vercel.sh/default`
}