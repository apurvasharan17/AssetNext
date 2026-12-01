'use client';

import { useEffect, useMemo, useState } from 'react';
import { notificationService, logService } from '@/lib/api/services';
import { Empty, Loading, useToast, fmtDateTime, errMsg } from '@/components/ui';
import type { ActivityLog, Notification } from '@/types';
import { useUser } from '@/context/AuthContext';

const TYPE_ICON: Record<string, string> = {
  'Asset Assigned': '⇄', 'Return Recorded': '✓', 'Transfer Requested': '⇄',
  'Transfer Approved': '✓', 'Transfer Rejected': '✕',
  'Maintenance Request': '✚', 'Maintenance Approved': '✓', 'Maintenance Rejected': '✕', 'Maintenance Resolved': '✓',
  'Booking Confirmed': '◷', 'Booking Cancelled': '✕', 'Booking Reminder': '◷', 'Booking Rescheduled': '◷',
  'Overdue Return Alert': '⚠', 'Overdue Return': '⚠',
  'Audit Assigned': '☑', 'Audit Discrepancy Flagged': '⚠', 'Audit Closed': '☑',
  'Role Updated': '◎',
};

export default function ActivityPage() {
  const { hasRole } = useUser();
  const toast = useToast();
  const seesAll = hasRole('Admin', 'Asset Manager');

  const [tab, setTab] = useState('notifications');
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [logs, setLogs] = useState<ActivityLog[] | null>(null);
  const [query, setQuery] = useState('');

  const load = (): void => {
    notificationService.list().then(setNotifications).catch((e) => toast(errMsg(e), 'error'));
    logService.list().then(setLogs).catch(() => setLogs([]));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const unread = notifications?.filter((n) => !n.read).length ?? 0;

  const markAll = async () => {
    await notificationService.readAll();
    load();
  };

  const markOne = async (n: Notification) => {
    if (n.read) return;
    await notificationService.read(n.id);
    setNotifications((list) => list && list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
  };

  const filteredLogs = useMemo(() => {
    if (!logs) return null;
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) => l.action.toLowerCase().includes(q) || l.actorName.toLowerCase().includes(q));
  }, [logs, query]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Activity Logs & Notifications</h1>
          <div className="page-sub">Everything that happened — without digging for updates.</div>
        </div>
        {tab === 'notifications' && unread > 0 && (
          <button className="btn btn-outline" onClick={markAll}>Mark all read ({unread})</button>
        )}
      </div>

      <div className="tabs">
        <button className={`tab ${tab === 'notifications' ? 'active' : ''}`} onClick={() => setTab('notifications')}>
          Notifications{unread > 0 && ` (${unread})`}
        </button>
        <button className={`tab ${tab === 'log' ? 'active' : ''}`} onClick={() => setTab('log')}>
          Activity log
        </button>
      </div>

      {tab === 'notifications' && (!notifications ? <Loading /> : notifications.length === 0 ? (
        <div className="card"><Empty icon="◔" title="No notifications yet"
          hint="Assignments, approvals, reminders and alerts will land here." /></div>
      ) : (
        <div className="card">
          {notifications.map((n, i) => (
            <div key={n.id} onClick={() => markOne(n)}
              style={{
                display: 'flex', gap: 12, padding: '13px 18px', cursor: n.read ? 'default' : 'pointer',
                borderBottom: i < notifications.length - 1 ? '1px solid var(--line)' : 'none',
                background: n.read ? 'transparent' : 'var(--brand-soft)',
              }}>
              <span style={{ fontSize: 16, width: 22, textAlign: 'center', color: 'var(--brand)' }}>
                {TYPE_ICON[n.type] || '◔'}
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: n.read ? 500 : 700, fontSize: 13.5, color: 'var(--ink)' }}>{n.type}</div>
                <div className="small" style={{ color: 'var(--ink-soft)' }}>{n.message}</div>
              </div>
              <span className="small muted mono" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(n.createdAt)}</span>
            </div>
          ))}
        </div>
      ))}

      {tab === 'log' && (
        <>
          <div className="toolbar">
            <input type="search" placeholder="Search actions or people…" style={{ width: 280 }}
              value={query} onChange={(e) => setQuery(e.target.value)} />
            <div className="small muted">
              {seesAll ? 'Full organization log' : 'Your actions'}{filteredLogs ? ` · ${filteredLogs.length} entries` : ''}
            </div>
          </div>
          {!filteredLogs ? <Loading /> : filteredLogs.length === 0 ? (
            <div className="card"><Empty icon="≡" title="No log entries match" /></div>
          ) : (
            <div className="card table-wrap">
              <table className="data">
                <thead><tr><th style={{ width: 170 }}>Who</th><th>What</th><th style={{ width: 150 }}>When</th></tr></thead>
                <tbody>
                  {filteredLogs.map((l) => (
                    <tr key={l.id}>
                      <td><b>{l.actorName}</b></td>
                      <td>{l.action}</td>
                      <td className="mono muted">{fmtDateTime(l.at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
