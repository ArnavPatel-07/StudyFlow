const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

// Socket.io lives on the same host as the REST API (just without /api/v1)
export const SOCKET_URL = BASE_URL.replace(/\/api\/v1\/?$/, '');

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const getToken = () => {
  if (typeof window === "undefined") return null;
  return localStorage.getItem('slp_token');
};

const request = async (endpoint: string, options: RequestInit = {}) => {
  const token = getToken();

  const config: RequestInit = {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((options.headers as Record<string, string>) || {}),
    },
  };

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${endpoint}`, config);
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, 'NETWORK');
  }

  // Rate-limit pages, proxies and crashes may not return JSON — never let that blow up the UI.
  let data: any = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    // Expired / invalid token on a protected call: sign the user out instead of leaving a broken page.
    const isAuthForm = endpoint.startsWith('/auth/') && endpoint !== '/auth/me';
    if (response.status === 401 && token && !isAuthForm && typeof window !== "undefined") {
      localStorage.removeItem('slp_token');
      localStorage.removeItem('slp_user');
      window.location.assign('/auth');
    }
    throw new ApiError(
      data?.error?.message || `Request failed (${response.status})`,
      response.status,
      data?.error?.code,
    );
  }

  return data;
};

export const api = {
  get: (endpoint: string) => request(endpoint),
  post: (endpoint: string, body?: unknown) =>
    request(endpoint, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  put: (endpoint: string, body: unknown) =>
    request(endpoint, { method: 'PUT', body: JSON.stringify(body) }),
  patch: (endpoint: string, body?: unknown) =>
    request(endpoint, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  delete: (endpoint: string) =>
    request(endpoint, { method: 'DELETE' }),
};

export const apiErrorMessage = (err: unknown, fallback = 'Something went wrong') => {
  if (err instanceof Error) return err.message;
  return fallback;
};

// ---- cached user helpers (the streak etc. live on the server; localStorage is only a copy) ----
export const getStoredUser = (): Record<string, any> => {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem('slp_user') || '{}');
  } catch {
    return {};
  }
};

export async function syncUser() {
  try {
    const res = await api.get('/auth/me');
    const merged = { ...getStoredUser(), ...res.data };
    localStorage.setItem('slp_user', JSON.stringify(merged));
    return merged as Record<string, any>;
  } catch {
    return null;
  }
}
