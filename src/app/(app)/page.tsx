'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { statsService, logService } from '@/lib/api/services';
import { Kpi, Badge, TagChip, Loading, Empty, fmtDate, fmtDateTime, errMsg } from '@/components/ui';
import { useUser } from '@/context/AuthContext';
import type { ActivityLog, DashboardStats } from '@/types';

export default function DashboardPage() {
  const { user, hasRole } = useUser();
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recent, setRecent] = useState<ActivityLog[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    statsService.dashboard().then(setStats).catch((e) => setError(errMsg(e)));
    logService.list().then((l) => setRecent(l.slice(0, 6))).catch(() => {});
  }, []);

  if (error) return <Empty icon="⚠" title="Couldn't load the dashboard" hint={error} />;
  if (!stats) return <Loading />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, {user.name.split(' ')[0]}</h1>
          <div className="page-sub">Your operational snapshot for today.</div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {hasRole('Admin', 'Asset Manager') && (
            <button className="btn btn-primary" onClick={() => router.push('/assets?new=1')}>+ Register Asset</button>
          )}
          <button className="btn btn-outline" onClick={() => router.push('/bookings')}>Book Resource</button>
          <button className="btn btn-outline" onClick={() => router.push('/maintenance?new=1')}>Raise Maintenance Request</button>
        </div>
      </div>

      <div className="kpi-grid">
        <Kpi label="Assets Available" value={stats.assetsAvailable} icon="▤" />
        <Kpi label="Assets Allocated" value={stats.assetsAllocated} accent="var(--blue)" icon="⇄" />
        <Kpi label="Maintenance Open" value={stats.maintenanceToday} accent="var(--amber)" icon="✚" />
        <Kpi label="Active Bookings" value={stats.activeBookings} accent="var(--violet)" icon="◷" />
        <Kpi label="Pending Transfers" value={stats.pendingTransfers} accent="var(--ink-soft)" icon="⇌" />
        <Kpi
          label="Overdue Returns" value={stats.overdueReturns.length} accent="var(--danger)" icon="⚠"
          foot={stats.overdueReturns.length ? 'Needs follow-up' : 'All clear'}
          footClass={stats.overdueReturns.length ? '' : 'muted'}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 10 }}>
            <h3 style={{ fontSize: 15, color: 'var(--danger)' }}>Overdue returns</h3>
            <div className="small muted">Past their expected return date.</div>
          </div>
          {stats.overdueReturns.length === 0 ? (
            <Empty icon="✓" title="Nothing overdue" hint="Every allocated asset is within its return window." />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead><tr><th>Asset</th><th>Held by</th><th>Due</th><th></th></tr></thead>
                <tbody>
                  {stats.overdueReturns.map((r) => (
                    <tr key={r.id}>
                      <td><TagChip tag={r.asset?.tag} /> <span style={{ marginLeft: 6 }}>{r.asset?.name}</span></td>
                      <td>{r.holder?.name}</td>
                      <td className="mono" style={{ color: 'var(--danger)' }}>{fmtDate(r.expectedReturn)}</td>
                      <td><Badge status="Overdue" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 10 }}>
            <h3 style={{ fontSize: 15 }}>Upcoming returns</h3>
            <div className="small muted">Due within the next 14 days.</div>
          </div>
          {stats.upcomingReturns.length === 0 ? (
            <Empty icon="◷" title="No returns due soon" />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead><tr><th>Asset</th><th>Held by</th><th>Due</th></tr></thead>
                <tbody>
                  {stats.upcomingReturns.map((r) => (
                    <tr key={r.id}>
                      <td><TagChip tag={r.asset?.tag} /> <span style={{ marginLeft: 6 }}>{r.asset?.name}</span></td>
                      <td>{r.holder?.name}</td>
                      <td className="mono">{fmtDate(r.expectedReturn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 10 }}>
            <h3 style={{ fontSize: 15 }}>Recent activity</h3>
            <div className="small muted">Latest actions across the system.</div>
          </div>
          {recent.length === 0 ? (
            <Empty icon="≡" title="No activity yet" />
          ) : (
            <div>
              {recent.map((l, i) => (
                <div key={l.id} style={{ display: 'flex', gap: 10, padding: '9px 18px',
                  borderBottom: i < recent.length - 1 ? '1px solid var(--line)' : 'none' }}>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontWeight: 600 }}>{l.actorName}</span>{' '}
                    <span className="small" style={{ color: 'var(--ink-soft)' }}>{l.action}</span>
                  </div>
                  <span className="small muted mono" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(l.at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
