// Centralized API Client Layer for ProcureFlow

const API_BASE_URL = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'procureflow_jwt_token';

export class ApiError extends Error {
  status: number;
  data: any;
  isApiError: boolean;

  constructor(status: number, message: string, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.isApiError = true;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export const getAuthToken = (): string | null => {
  return localStorage.getItem(TOKEN_KEY);
};

export const setAuthToken = (token: string | null) => {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
};

// The hosted backend sleeps when idle and can need over two minutes to start. While it starts, requests fail or
// hang, so every request first waits for /api/health. Requests themselves are never re-sent, which means
// a write (payment, approval, ...) can never be submitted twice by this logic.
const WAKE_TIMEOUT_MS = 300_000;
const HEALTH_ATTEMPT_TIMEOUT_MS = 30_000;
const HEALTH_RETRY_DELAY_MS = 3_000;
const READY_TTL_MS = 5 * 60_000;

let lastReachableAt = 0;
let wakeInFlight: Promise<boolean> | null = null;

async function pollHealth(): Promise<boolean> {
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HEALTH_ATTEMPT_TIMEOUT_MS);
    try {
      const res = await fetch(`${API_BASE_URL}/api/health`, { signal: controller.signal, cache: 'no-store' });
      if (res.ok) {
        lastReachableAt = Date.now();
        return true;
      }
    } catch {
      // Still starting (or offline): try again until the deadline.
    } finally {
      clearTimeout(timer);
    }
    await new Promise((resolve) => setTimeout(resolve, HEALTH_RETRY_DELAY_MS));
  }
  return false;
}

/** Resolves true once the backend answers, false if it does not within the time limit. Concurrent calls share one check. */
export function waitForBackend(): Promise<boolean> {
  // Same-origin setups (local development) have no sleeping backend.
  if (!API_BASE_URL || Date.now() - lastReachableAt < READY_TTL_MS) return Promise.resolve(true);
  if (!wakeInFlight) {
    wakeInFlight = pollHealth().finally(() => {
      wakeInFlight = null;
    });
  }
  return wakeInFlight;
}

interface RequestOptions extends RequestInit {
  params?: Record<string, any>;
}

export async function apiRequest<T = any>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;

  if (options.params) {
    const searchParams = new URLSearchParams();
    Object.entries(options.params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        searchParams.append(key, String(val));
      }
    });
    const qs = searchParams.toString();
    if (qs) {
      url += (url.includes('?') ? '&' : '?') + qs;
    }
  }

  if (!(await waitForBackend())) {
    throw new ApiError(0, 'The server did not start in time. Please wait a minute and try again.');
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });
    lastReachableAt = Date.now();

    if (response.status === 204) {
      return {} as T;
    }

    const contentType = response.headers.get('content-type');
    const isJson = contentType && contentType.includes('application/json');
    const data = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      let message = `Request failed with status ${response.status}`;
      if (data && typeof data === 'object') {
        if (data.validationErrors && typeof data.validationErrors === 'object' && Object.keys(data.validationErrors).length > 0) {
          message = Object.entries(data.validationErrors)
            .map(([field, msg]) => `${field}: ${msg}`)
            .join(', ');
        } else if (data.message) {
          message = data.message;
        } else if (data.error) {
          message = data.error;
        } else if (Array.isArray(data.errors) && data.errors.length > 0) {
          message = data.errors.map((e: any) => e.defaultMessage || e.message || JSON.stringify(e)).join(', ');
        }
      } else if (typeof data === 'string' && data.trim()) {
        message = data;
      }

      if (response.status === 401) {
        setAuthToken(null);
        window.dispatchEvent(new CustomEvent('procureflow:unauthorized'));
      }

      throw new ApiError(response.status, message, data);
    }

    return data as T;
  } catch (error: any) {
    if (error instanceof ApiError || error?.isApiError || error?.name === 'ApiError') {
      throw error;
    }
    // Network error: check the backend again before the next request.
    lastReachableAt = 0;
    throw new ApiError(
      0,
      API_BASE_URL
        ? 'The server could not be reached. Please check your connection and try again.'
        : 'Backend service unreachable at http://localhost:8080. Please check backend service.'
    );
  }
}

// REST helper methods
export const api = {
  get: <T = any>(endpoint: string, params?: Record<string, any>) =>
    apiRequest<T>(endpoint, { method: 'GET', params }),
  post: <T = any>(endpoint: string, body?: any) =>
    apiRequest<T>(endpoint, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  put: <T = any>(endpoint: string, body?: any) =>
    apiRequest<T>(endpoint, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  patch: <T = any>(endpoint: string, body?: any) =>
    apiRequest<T>(endpoint, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  delete: <T = any>(endpoint: string) =>
    apiRequest<T>(endpoint, { method: 'DELETE' }),
};
