'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Loading } from './ui';
import type { Role } from '@/types';

/** Client-side session gate (the token lives in localStorage, so this can't run on the server). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);
  if (loading || !user) return <Loading label="Checking your session…" style={{ margin: 24 }} />;
  return <>{children}</>;
}

/** Hides a screen from roles that can't use it. The API enforces the same rules server-side. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { hasRole } = useAuth();
  const router = useRouter();
  const allowed = hasRole(...roles);
  useEffect(() => {
    if (!allowed) router.replace('/');
  }, [allowed, router]);
  return allowed ? <>{children}</> : null;
}
