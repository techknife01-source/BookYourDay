import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import authApi, { RegisterPayload } from '../api/authApi';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '../api/client';
import { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authModalOpen: boolean;
  openAuthModal: (defaultMode?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  authModalMode: 'login' | 'register';
  login: (email: string, password: string, phone?: string) => Promise<UserProfile>;
  register: (payload: RegisterPayload) => Promise<UserProfile>;
  logout: () => void;
  refreshUser: () => Promise<UserProfile | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => authApi.getStoredToken());
  const [user, setUser] = useState<UserProfile | null>(() => {
    const storedToken = authApi.getStoredToken();
    return storedToken ? authApi.getStoredUser() : null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(authApi.getStoredToken()));
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  const syncFromStorage = useCallback(() => {
    const nextToken = authApi.getStoredToken();
    const nextUser = nextToken ? authApi.getStoredUser() : null;

    if (!nextToken) {
      if (localStorage.getItem(AUTH_USER_KEY)) {
        localStorage.removeItem(AUTH_USER_KEY);
      }
      setToken(null);
      setUser(null);
      return;
    }

    setToken(nextToken);
    if (nextUser) {
      setUser(nextUser);
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    const currentToken = authApi.getStoredToken();
    if (!currentToken) {
      setToken(null);
      setUser(null);
      setIsLoading(false);
      return null;
    }

    try {
      const verifiedUser = await authApi.getProfile();
      if (verifiedUser) {
        setToken(authApi.getStoredToken());
        setUser(verifiedUser);
        return verifiedUser;
      } else {
        setToken(null);
        setUser(null);
        return null;
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Verify persisted token against /api/auth/me on mount
    if (authApi.getStoredToken()) {
      refreshUser();
    } else {
      authApi.clearSession();
      setIsLoading(false);
    }

    const handleStorageEvent = (e: StorageEvent) => {
      if (!e.key || e.key === AUTH_TOKEN_KEY || e.key === AUTH_USER_KEY) {
        syncFromStorage();
      }
    };

    const handleSessionExpired = () => {
      setToken(null);
      setUser(null);
    };

    window.addEventListener('storage', handleStorageEvent);
    window.addEventListener('byd_auth_change', syncFromStorage);
    window.addEventListener('byd_session_expired', handleSessionExpired);

    return () => {
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('byd_auth_change', syncFromStorage);
      window.removeEventListener('byd_session_expired', handleSessionExpired);
    };
  }, [refreshUser, syncFromStorage]);

  const login = useCallback(async (email: string, password: string, phone?: string): Promise<UserProfile> => {
    const res = await authApi.login(email, password, phone);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<UserProfile> => {
    const res = await authApi.register(payload);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    authApi.logout();
    setToken(null);
    setUser(null);
  }, []);

  const openAuthModal = useCallback((defaultMode: 'login' | 'register' = 'login') => {
    setAuthModalMode(defaultMode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        isLoading,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        authModalMode,
        login,
        register,
        logout,
        refreshUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
