'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { authService } from '@/lib/api/services';
import { getToken, setToken } from '@/lib/api/client';
import type { Role, User } from '@/types';

interface AuthValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  signup: (payload: { name: string; email: string; password: string }) => Promise<User>;
  logout: () => void;
  hasRole: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Session validation on load: if a token exists, confirm it's still valid.
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    authService
      .me()
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { token, user: u } = await authService.login(email, password);
    setToken(token);
    setUser(u);
    return u;
  }, []);

  const signup = useCallback(async (payload: { name: string; email: string; password: string }) => {
    const { token, user: u } = await authService.signup(payload);
    setToken(token);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const hasRole = useCallback((...roles: Role[]) => !!user && roles.includes(user.role), [user]);

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** For screens rendered inside the authenticated shell, where `user` is guaranteed. */
export function useUser(): AuthValue & { user: User } {
  const ctx = useAuth();
  if (!ctx.user) throw new Error('useUser called outside the authenticated area');
  return ctx as AuthValue & { user: User };
}
