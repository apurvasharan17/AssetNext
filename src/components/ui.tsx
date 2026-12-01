'use client';

import { createContext, useCallback, useContext, useState, type CSSProperties, type ReactNode } from 'react';

/* ---------- Toasts ---------- */
type ToastType = 'ok' | 'error';
type ToastFn = (message: string, type?: ToastType) => void;
const ToastContext = createContext<ToastFn | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: string; message: string; type: ToastType }[]>([]);
  const toast = useCallback<ToastFn>((message, type = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>{t.message}</div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export function useToast(): ToastFn {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

/* ---------- Modal ---------- */
interface ModalProps {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}
export function Modal({ title, onClose, children, footer, wide }: ModalProps) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { maxWidth: 680 } : undefined} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="modal-x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Asset tag chip (signature element) ---------- */
export const TagChip = ({ tag }: { tag?: string | null }) => <span className="tag-chip">{tag}</span>;

/* ---------- Status badge — one source of truth for every screen ---------- */
const STATUS_COLOR: Record<string, string> = {
  // Asset lifecycle
  Available: 'green', Allocated: 'blue', Reserved: 'violet',
  'Under Maintenance': 'amber', Lost: 'red', Retired: 'gray', Disposed: 'gray',
  // Generic
  Active: 'green', Inactive: 'gray',
  // Workflows
  Pending: 'amber', Approved: 'green', Rejected: 'red',
  'Technician Assigned': 'violet', 'In Progress': 'blue', Resolved: 'green',
  Requested: 'amber',
  // Bookings
  Upcoming: 'blue', Ongoing: 'green', Completed: 'gray', Cancelled: 'red',
  // Audit
  Verified: 'green', Missing: 'red', Damaged: 'amber', Overdue: 'red',
  Open: 'blue', Closed: 'gray',
};
const LIVE_STATUSES = ['Ongoing', 'In Progress'];
export const Badge = ({ status }: { status?: string | null }) => (
  <span className={`badge ${STATUS_COLOR[status ?? ''] || 'gray'} ${LIVE_STATUSES.includes(status ?? '') ? 'live' : ''}`}>{status}</span>
);

/* ---------- KPI card ---------- */
interface KpiProps {
  label: string;
  value: ReactNode;
  accent?: string;
  foot?: ReactNode;
  footClass?: string;
  icon?: ReactNode;
}
export function Kpi({ label, value, accent = 'var(--brand)', foot, footClass, icon }: KpiProps) {
  return (
    <div className="card kpi">
      {icon && <div className="kpi-ico" aria-hidden="true">{icon}</div>}
      <div className="kpi-accent" style={{ background: accent }} />
      <div className="kpi-num">{value}</div>
      <div className="kpi-label">{label}</div>
      {foot && <div className={`kpi-foot ${footClass || 'muted'}`}>{foot}</div>}
    </div>
  );
}

/* ---------- Empty state ---------- */
export function Empty({ icon = '▦', title, hint }: { icon?: ReactNode; title: string; hint?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-ico">{icon}</div>
      <h3>{title}</h3>
      {hint && <div className="small">{hint}</div>}
    </div>
  );
}

/* ---------- Loading ---------- */
export const Loading = ({ label = 'Loading…', style }: { label?: string; style?: CSSProperties }) => (
  <div className="card" style={{ padding: '18px 22px', ...style }} aria-label={label} role="status">
    <div className="skeleton-row" style={{ width: '38%' }} />
    <div className="skeleton-row" style={{ width: '86%' }} />
    <div className="skeleton-row" style={{ width: '72%' }} />
    <div className="skeleton-row" style={{ width: '64%' }} />
  </div>
);

/* ---------- Date helpers used across screens ---------- */
type DateInput = string | number | Date | null | undefined;
export const fmtDate = (d: DateInput) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const fmtDateTime = (d: DateInput) =>
  d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

/** Error message from anything thrown. */
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
