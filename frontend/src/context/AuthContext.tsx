import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { authApi } from '../api/client';
import type { AuthTokenResponse, UserProfile } from '../types/domain';

type AuthResponseWithUser = AuthTokenResponse & { user?: UserProfile };

export type UserUpdater =
  | Partial<UserProfile>
  | ((prev: UserProfile | null) => UserProfile | null);

export interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<AuthResponseWithUser>;
  register: (credentials: { email: string; password: string }) => Promise<AuthResponseWithUser>;
  logout: () => void;
  refreshUser: () => Promise<UserProfile | null>;
  updateUser: (updater: UserUpdater) => void;
  isSlotModalOpen: boolean;
  openSlotModal: () => void;
  closeSlotModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('pt_token'));
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);

  const openSlotModal = useCallback(() => setIsSlotModalOpen(true), []);
  const closeSlotModal = useCallback(() => setIsSlotModalOpen(false), []);

  const updateUser = useCallback((updater: UserUpdater) => {
    setUser((prev) => {
      if (typeof updater === 'function') {
        return updater(prev);
      }
      return prev ? { ...prev, ...updater } : null;
    });
  }, []);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    const activeToken = localStorage.getItem('pt_token');
    if (!activeToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return null;
    }
    try {
      const me = await authApi.me();
      setUser(me);
      return me;
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      if (status === 401 || status === 403) {
        localStorage.removeItem('pt_token');
        setToken(null);
        setUser(null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async ({ email, password }: { email: string; password: string }): Promise<AuthResponseWithUser> => {
      const data = (await authApi.login({ email, password })) as AuthResponseWithUser;
      if (data?.access_token) {
        localStorage.setItem('pt_token', data.access_token);
        setToken(data.access_token);
      }
      if (data?.user) {
        setUser(data.user);
      } else {
        await refreshUser();
      }
      return data;
    },
    [refreshUser]
  );

  const register = useCallback(
    async ({ email, password }: { email: string; password: string }): Promise<AuthResponseWithUser> => {
      const data = (await authApi.register({ email, password })) as AuthResponseWithUser;
      if (data?.access_token) {
        localStorage.setItem('pt_token', data.access_token);
        setToken(data.access_token);
      }
      if (data?.user) {
        setUser(data.user);
      } else {
        await refreshUser();
      }
      return data;
    },
    [refreshUser]
  );

  const logout = useCallback(() => {
    localStorage.removeItem('pt_token');
    setToken(null);
    setUser(null);
    setIsSlotModalOpen(false);
  }, []);

  const value: AuthContextValue = {
    user,
    token,
    loading,
    login,
    register,
    logout,
    refreshUser,
    updateUser,
    isSlotModalOpen,
    openSlotModal,
    closeSlotModal,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
