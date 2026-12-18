import apiClient, { AUTH_TOKEN_KEY, AUTH_USER_KEY } from './client';
import { UserProfile, ApiResponse } from '../types';

export interface AuthLoginResponse {
  token: string;
  user: UserProfile;
  data: UserProfile;
  message?: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
}

function extractAuthSession(payload: any): { token: string; user: UserProfile } {
  if (!payload || payload.success !== true) {
    throw new Error(payload?.message || payload?.error?.details || 'Authentication failed.');
  }

  const token = payload.token || payload.data?.token;
  const userObj: UserProfile | null =
    payload.user ||
    payload.data?.user ||
    (payload.data?.id ? payload.data : null);

  if (!token || typeof token !== 'string' || token === 'undefined' || token === 'null') {
    throw new Error('Authentication succeeded but session token is missing.');
  }

  if (!userObj || !userObj.id || !userObj.email) {
    throw new Error('Authentication succeeded but user profile data is incomplete.');
  }

  return { token, user: userObj };
}

export const authApi = {
  persistSession: (token: string, user: UserProfile): void => {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    // Clean up legacy duplicated keys if present
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.dispatchEvent(new Event('byd_auth_change'));
  },

  clearSession: (): void => {
    try {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      localStorage.removeItem(AUTH_USER_KEY);
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('byd_wishlist_cache_v1');
      window.dispatchEvent(new Event('byd_auth_change'));
    } catch {
      // ignore storage errors
    }
  },

  getStoredToken: (): string | null => {
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      if (token && token.trim() !== '' && token !== 'undefined' && token !== 'null') {
        return token.trim();
      }
      return null;
    } catch {
      return null;
    }
  },

  getStoredUser: (): UserProfile | null => {
    try {
      const raw = localStorage.getItem(AUTH_USER_KEY);
      if (!raw || raw === 'undefined' || raw === 'null') return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.id || !parsed.email) {
        return null;
      }
      return parsed as UserProfile;
    } catch {
      // Corrupted JSON in localStorage
      localStorage.removeItem(AUTH_USER_KEY);
      return null;
    }
  },

  login: async (email: string, password: string, phone?: string): Promise<AuthLoginResponse> => {
    const response = await apiClient.post<ApiResponse<any> & { token?: string; user?: UserProfile; message?: string }>('/auth/login', {
      email: email.trim(),
      password,
      ...(phone ? { phone: phone.trim() } : {})
    });

    const { token, user } = extractAuthSession(response.data);
    authApi.persistSession(token, user);

    return {
      token,
      user,
      data: user,
      message: response.data?.message
    };
  },

  register: async (payload: RegisterPayload): Promise<AuthLoginResponse> => {
    const response = await apiClient.post<ApiResponse<any> & { token?: string; user?: UserProfile; message?: string }>('/auth/register', {
      name: payload.name.trim(),
      email: payload.email.trim(),
      password: payload.password,
      phone: payload.phone ? payload.phone.trim() : ''
    });

    const { token, user } = extractAuthSession(response.data);
    authApi.persistSession(token, user);

    return {
      token,
      user,
      data: user,
      message: response.data?.message
    };
  },

  getProfile: async (): Promise<UserProfile | null> => {
    try {
      const response = await apiClient.get<ApiResponse<UserProfile> & { user?: UserProfile }>('/auth/me');
      if (response.data && response.data.success === true) {
        const userObj = response.data.user || response.data.data || null;
        if (userObj && userObj.id) {
          localStorage.setItem(AUTH_USER_KEY, JSON.stringify(userObj));
          return userObj;
        }
      }
      return null;
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        authApi.clearSession();
      }
      return null;
    }
  },

  logout: (): void => {
    // Best-effort server logout notification; local session clears immediately
    const token = authApi.getStoredToken();
    if (token) {
      apiClient.post('/auth/logout', {}).catch(() => null);
    }
    authApi.clearSession();
  },

  isAuthenticated: (): boolean => {
    return Boolean(authApi.getStoredToken());
  }
};

export default authApi;
