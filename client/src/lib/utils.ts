
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: Date | string): string {
  if (!date) return '';
  
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

/**
 * Retrieve the JWT access token from localStorage.
 * Works in PWA standalone mode where cookies are unavailable.
 */
export function getAccessToken(): string | null {
  try {
    const stored = localStorage.getItem('user');
    if (stored) {
      return JSON.parse(stored).accessToken || null;
    }
  } catch { /* ignore parse errors */ }
  return null;
}

/**
 * Centralized fetch wrapper that ensures credentials and Bearer token
 * are always included. The Bearer header is critical for PWA standalone
 * mode where cookies are not available.
 */
export async function fetchWithCredentials(
  url: string, 
  options: RequestInit = {}
): Promise<Response> {
  const token = getAccessToken();

  const mergedOptions: RequestInit = {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers as Record<string, string>),
    },
  };

  return fetch(url, mergedOptions);
}

/**
 * Convenient wrapper for JSON POST requests with credentials
 */
export async function postJSON(
  url: string, 
  data: any, 
  options: RequestInit = {}
): Promise<Response> {
  return fetchWithCredentials(url, {
    ...options,
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/**
 * Convenient wrapper for authenticated fetch requests.
 * Prefer fetchWithCredentials() which auto-attaches the token.
 * Use this only when you need to pass an explicit token.
 */
export async function fetchWithAuth(
  url: string, 
  accessToken: string | undefined, 
  options: RequestInit = {}
): Promise<Response> {
  const headers = {
    ...options.headers,
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  return fetchWithCredentials(url, {
    ...options,
    headers,
  });
}
