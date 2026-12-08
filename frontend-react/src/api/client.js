import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api';
export const BACKEND_ORIGIN = import.meta.env.VITE_BACKEND_ORIGIN || 'http://localhost:5001';
export const TOKEN_KEY = 'odms_access_token';
export const USER_KEY = 'odms_user';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/register');
    if (status === 401 && !isAuthEndpoint) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export function extractApiError(err, fallback = 'Something went wrong. Please try again.') {
  const body = err?.response?.data;
  if (body?.error?.details && typeof body.error.details === 'object') {
    const first = Object.values(body.error.details)[0];
    if (first) return String(first);
  }
  if (body?.message) return body.message;
  if (body?.error?.message) return body.error.message;
  return fallback;
}

export function cleanParams(params = {}) {
  const result = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== null && val !== undefined && val !== '') {
      result[key] = val;
    }
  });
  return result;
}

export default apiClient;
