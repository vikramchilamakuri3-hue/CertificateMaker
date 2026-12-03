// ============================================================
// The single door to the FastAPI backend.
// ------------------------------------------------------------
// Supabase JS keeps the auth session (tokens, refresh, recovery
// links). Every business call goes to FastAPI with that token in
// the Authorization header; FastAPI forwards it to Postgres so
// row level security still decides what the request may touch.
// ============================================================
import { supabase } from './supabase';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function describe(data, status) {
  const detail = data?.detail;
  if (Array.isArray(detail)) {
    return detail
      .map((issue) => {
        const field = Array.isArray(issue.loc) ? issue.loc.slice(1).join('.') : '';
        return field ? `${field}: ${issue.msg}` : issue.msg;
      })
      .join('; ');
  }
  if (typeof detail === 'string' && detail.trim()) return detail;
  return `Request failed (${status}).`;
}

async function accessToken() {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
}

export async function apiRequest(path, { method = 'GET', body, form, signal } = {}) {
  const token = await accessToken();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (form) {
    payload = form; // browser sets the multipart boundary
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, { method, headers, body: payload, signal });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError(
      `Cannot reach the API at ${API_URL}. Start the FastAPI server (uvicorn app.main:app --reload) and check VITE_API_URL.`,
      0
    );
  }

  if (response.status === 204) return null;

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }
  if (!response.ok) throw new ApiError(describe(data, response.status), response.status);
  return data;
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body }),
  put: (path, body, options) => apiRequest(path, { ...options, method: 'PUT', body }),
  del: (path, options) => apiRequest(path, { ...options, method: 'DELETE' }),
  upload: (path, form) => apiRequest(path, { method: 'POST', form }),
};

export function query(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}
