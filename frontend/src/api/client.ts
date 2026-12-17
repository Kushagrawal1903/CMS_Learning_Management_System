import axios from 'axios';

// Dynamically resolve backend API host based on environment and browser context
export const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  if (typeof window !== 'undefined') {
    // If running in production on standard HTTPS/HTTP ports (e.g. cms3.ipsacademy.net), route via reverse-proxy /lms-api
    if (!window.location.port || window.location.port === '80' || window.location.port === '443') {
      return `${window.location.origin}/lms-api/v1`;
    }
    // Local development fallback to direct LMS backend port
    const hostname = window.location.hostname;
    return `http://${hostname}:8002/api/v1`;
  }
  return 'http://localhost:8002/api/v1';
};

// Dynamically resolve media root for uploaded videos / assets
export const getMediaBaseUrl = () => {
  if (import.meta.env.VITE_MEDIA_URL) {
    return import.meta.env.VITE_MEDIA_URL;
  }
  if (typeof window !== 'undefined') {
    if (!window.location.port || window.location.port === '80' || window.location.port === '443') {
      return `${window.location.origin}/lms-media`;
    }
    const hostname = window.location.hostname;
    return `http://${hostname}:8002`;
  }
  return 'http://localhost:8002';
};

export const api = axios.create({
  baseURL: getApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT access token if present
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('lms_access_token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 unauthenticated with single-flight refresh token retry
let refreshPromise: Promise<string | null> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !String(originalRequest.url || '').includes('/auth/login') &&
      !String(originalRequest.url || '').includes('/auth/refresh')
    ) {
      const refreshToken = localStorage.getItem('lms_refresh_token');
      if (refreshToken) {
        originalRequest._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post(`${getApiBaseUrl()}/auth/refresh`, { refresh_token: refreshToken })
              .then((res) => {
                const { access_token, refresh_token: nextRefresh, user } = res.data;
                localStorage.setItem('lms_access_token', access_token);
                if (nextRefresh) localStorage.setItem('lms_refresh_token', nextRefresh);
                if (user) localStorage.setItem('lms_user', JSON.stringify(user));
                return access_token as string;
              })
              .catch(() => null)
              .finally(() => {
                refreshPromise = null;
              });
          }

          const newToken = await refreshPromise;
          if (newToken && originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return api(originalRequest);
          }
        } catch {
          // Fall through to logout redirect
        }
      }

      const path = window.location.pathname;
      const appBase = (import.meta.env.BASE_URL || '/lms').replace(/\/$/, '');
      if (
        path.includes('/learn') ||
        path.includes('/my-courses') ||
        path.includes('/instructor') ||
        path.includes('/checkout') ||
        path.includes('/certificates')
      ) {
        localStorage.removeItem('lms_access_token');
        localStorage.removeItem('lms_refresh_token');
        localStorage.removeItem('lms_user');
        window.location.href = `${appBase}/login?redirect=${encodeURIComponent(path)}`;
      }
    }
    return Promise.reject(error);
  }
);
