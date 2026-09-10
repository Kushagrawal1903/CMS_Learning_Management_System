import axios from 'axios';

// Dynamically resolve backend host based on current browser window location (localhost or 172.16.10.89)
const getApiBaseUrl = () => {
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    return `http://${hostname}:8002/api/v1`;
  }
  return 'http://localhost:8002/api/v1';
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
      if (path.startsWith('/learn') || path.startsWith('/my-courses') || path.startsWith('/instructor')) {
        localStorage.removeItem('lms_access_token');
        localStorage.removeItem('lms_user');
        window.location.href = `/login?redirect=${encodeURIComponent(path)}`;
      }
    }
    return Promise.reject(error);
  }
);
