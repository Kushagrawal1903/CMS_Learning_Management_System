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

// Handle 401 unauthenticated
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Don't auto-redirect if checking status on public pages
      const path = window.location.pathname;
      const appBase = (import.meta.env.BASE_URL || '/lms').replace(/\/$/, '');
      if (path.includes('/learn') || path.includes('/my-courses') || path.includes('/instructor')) {
        localStorage.removeItem('lms_access_token');
        localStorage.removeItem('lms_user');
        window.location.href = `${appBase}/login?redirect=${encodeURIComponent(path)}`;
      }
    }
    return Promise.reject(error);
  }
);
