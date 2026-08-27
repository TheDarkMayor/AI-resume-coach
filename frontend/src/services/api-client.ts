import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
  console.log(`API client connected to: ${API_BASE_URL}`);
}

// ─── Token storage ────────────────────────────────────────────────────────────
// The access token lives in memory AND sessionStorage so the session survives a
// page refresh within the same tab. sessionStorage (not localStorage) keeps the
// token out of reach of other tabs and is cleared when the tab closes. The
// short-lived access token is refreshed via the httpOnly refresh cookie anyway,
// so exposure is limited to a 15-minute window per tab.

const TOKEN_STORAGE_KEY = 'arc_access_token';

let accessToken: string | null = null;

// Restore token from sessionStorage on module load (after page refresh)
if (typeof window !== 'undefined') {
  try {
    accessToken = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    // sessionStorage unavailable (private mode etc.) — fall back to memory-only
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (typeof window !== 'undefined') {
    try {
      if (token) {
        window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore storage failures — memory copy still works
    }
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

// ─── Request interceptor: attach Bearer token ─────────────────────────────────

apiClient.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers['Authorization'] = `Bearer ${accessToken}`;
  }
  return config;
});

// ─── Response interceptor: auto-refresh on 401 ───────────────────────────────

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}> = [];

const processQueue = (error: AxiosError | null) => {
  failedQueue.forEach((prom) => (error ? prom.reject(error) : prom.resolve(null)));
  failedQueue = [];
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    // Format error message from API response details if available
    if (error.response?.data && typeof error.response.data === 'object') {
      const responseData = error.response.data as any;
      if (responseData.error) {
        if (responseData.error.code === 'VALIDATION_ERROR' && Array.isArray(responseData.error.details)) {
          error.message = responseData.error.details.map((d: any) => d.message).join(', ');
        } else if (responseData.error.message) {
          error.message = responseData.error.message;
        }
      }
    }

    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // Never attempt refresh for login, register, refresh, or requests that opted out
    if (
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/register') ||
      originalRequest.url?.includes('/auth/refresh') ||
      originalRequest.url?.includes('/auth/google') ||
      originalRequest.headers?.['X-Skip-Refresh']
    ) {
      return Promise.reject(error);
    }

    if (error.response?.status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }

    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/auth')) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      })
        .then(() => apiClient(originalRequest))
        .catch((err) => Promise.reject(err));
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const { data } = await apiClient.post('/auth/refresh');
      if (data?.data?.accessToken) {
        setAccessToken(data.data.accessToken);
      }
      processQueue(null);
      return apiClient(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError as AxiosError);
      setAccessToken(null);
      if (typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard')) {
        window.location.href = '/auth/login?expired=true';
      }
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);
