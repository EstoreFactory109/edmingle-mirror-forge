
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
 * Centralized fetch wrapper that ensures credentials are always included
 * @param url - The URL to fetch
 * @param options - Standard fetch options
 * @returns Promise with the fetch response
 */
export async function fetchWithCredentials(
  url: string, 
  options: RequestInit = {}
): Promise<Response> {
  const defaultOptions: RequestInit = {
    credentials: 'include', // Always include cookies and authentication credentials
  };

  const mergedOptions = {
    ...defaultOptions,
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  };

  return fetch(url, mergedOptions);
}

/**
 * Convenient wrapper for JSON POST requests with credentials
 * @param url - The URL to post to
 * @param data - The data to send in the body
 * @param options - Additional fetch options
 * @returns Promise with the fetch response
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
 * Convenient wrapper for authenticated fetch requests
 * @param url - The URL to fetch
 * @param accessToken - The access token for authorization
 * @param options - Additional fetch options
 * @returns Promise with the fetch response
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
