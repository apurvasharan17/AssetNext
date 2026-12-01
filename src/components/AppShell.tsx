'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useUser } from '@/context/AuthContext';
import { notificationService } from '@/lib/api/services';
import type { Role } from '@/types';

type NavItem = { to: string; icon: string; text: string; roles: Role[] | null };

const NAV: { label: string; items: NavItem[] }[] = [
  {
    label: 'Overview',
    items: [{ to: '/', icon: '◫', text: 'Dashboard', roles: null }],
  },
  {
    label: 'Assets',
    items: [
      { to: '/assets', icon: '▤', text: 'Asset Directory', roles: null },
      { to: '/allocations', icon: '⇄', text: 'Allocation & Transfer', roles: null },
      { to: '/maintenance', icon: '✚', text: 'Maintenance', roles: null },
      { to: '/audits', icon: '☑', text: 'Audit Cycles', roles: null },
    ],
  },
  {
    label: 'Resources',
    items: [{ to: '/bookings', icon: '◷', text: 'Resource Booking', roles: null }],
  },
  {
    label: 'Insight',
    items: [
      { to: '/reports', icon: '◪', text: 'Reports & Analytics', roles: ['Admin', 'Asset Manager', 'Department Head'] },
      { to: '/activity', icon: '≡', text: 'Activity & Alerts', roles: null },
    ],
  },
  {
    label: 'Administration',
    items: [{ to: '/organization', icon: '⌂', text: 'Organization Setup', roles: ['Admin'] }],
  },
];

const TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/assets': 'Asset Directory',
  '/allocations': 'Allocation & Transfer',
  '/maintenance': 'Maintenance Management',
  '/audits': 'Audit Cycles',
  '/bookings': 'Resource Booking',
  '/reports': 'Reports & Analytics',
  '/activity': 'Activity Logs & Notifications',
  '/organization': 'Organization Setup',
};

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, logout, hasRole } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    notificationService.list().then((n) => setUnread(n.filter((x) => !x.read).length)).catch(() => {});
  }, [pathname]);

  const initials = user.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const isActive = (to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-mark">▣</div>
          AssetFlow
        </div>
        {NAV.map((group) => {
          const visible = group.items.filter((i) => !i.roles || hasRole(...i.roles));
          if (!visible.length) return null;
          return (
            <div className="nav-group" key={group.label}>
              <div className="nav-label">{group.label}</div>
              {visible.map((i) => (
                <Link key={i.to} href={i.to} className={`nav-item ${isActive(i.to) ? 'active' : ''}`}>
                  <span className="ico">{i.icon}</span>{i.text}
                </Link>
              ))}
            </div>
          );
        })}
        <div className="sidebar-foot">
          Signed in as<br /><b style={{ color: '#e6f0ec' }}>{user.name}</b>
          <button className="btn btn-sm btn-outline" style={{ marginTop: 10, width: '100%' }}
            onClick={() => { logout(); router.push('/login'); }}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-title">{TITLES[pathname] || 'AssetFlow'}</div>
          <div className="topbar-right">
            <button className="bell" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
              onClick={() => router.push('/activity')}>
              ◔{unread > 0 && <span className="bell-dot" />}
            </button>
            <span className="role-chip">{user.role}</span>
            <div className="avatar" title={user.email}>{initials}</div>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
