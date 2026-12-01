'use client';

import type { ReactNode } from 'react';
import { RequireAuth } from '@/components/guards';
import AppShell from '@/components/AppShell';

// Every screen in this route group needs a signed-in user and the sidebar shell.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}
