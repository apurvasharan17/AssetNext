'use client';

import { useEffect, useState } from 'react';
import { auditService, departmentService, employeeService } from '@/lib/api/services';
import { Modal, Badge, TagChip, Empty, Loading, useToast, fmtDate, fmtDateTime, errMsg } from '@/components/ui';
import { useUser } from '@/context/AuthContext';
import type { AuditDetail, AuditItem, AuditResult, AuditSummary, Department, User } from '@/types';

type AuditForm = {
  name: string; scopeType: 'all' | 'department' | 'location'; scopeValue: string;
  dateFrom: string; dateTo: string; auditorIds: string[];
};

/* ---------- Create cycle ---------- */
interface CreateModalProps { departments: Department[]; employees: User[]; onDone: () => void; onClose: () => void }

function CreateModal({ departments, employees, onDone, onClose }: CreateModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<AuditForm>({
    name: '', scopeType: 'all', scopeValue: '', dateFrom: '', dateTo: '', auditorIds: [],
  });
  const [busy, setBusy] = useState(false);

  const toggleAuditor = (id: string) => setForm((f) => ({
    ...f,
    auditorIds: f.auditorIds.includes(id) ? f.auditorIds.filter((x) => x !== id) : [...f.auditorIds, id],
  }));

  const save = async () => {
    setBusy(true);
    try {
      const created = await auditService.create(form);
      toast(`Cycle created — ${created.counts?.total ?? ''} assets in scope`);
      onDone();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="New audit cycle" onClose={onClose} wide
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save}
          disabled={busy || !form.name.trim() || form.auditorIds.length === 0 || (form.scopeType !== 'all' && !form.scopeValue)}>
          {busy ? 'Creating…' : 'Create cycle'}
        </button>
      </>}>
      <div className="field">
        <label>Cycle name</label>
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="e.g. Q3 2026 — Floor 2 verification" autoFocus />
      </div>
      <div className="field-row">
        <div className="field">
          <label>Scope</label>
          <select value={form.scopeType} onChange={(e) => setForm({ ...form, scopeType: e.target.value as AuditForm['scopeType'], scopeValue: '' })}>
            <option value="all">All assets</option>
            <option value="department">By department</option>
            <option value="location">By location</option>
          </select>
        </div>
        <div className="field">
          {form.scopeType === 'department' && (
            <>
              <label>Department</label>
              <select value={form.scopeValue} onChange={(e) => setForm({ ...form, scopeValue: e.target.value })}>
                <option value="">— Select —</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </>
          )}
          {form.scopeType === 'location' && (
            <>
              <label>Location contains</label>
              <input value={form.scopeValue} onChange={(e) => setForm({ ...form, scopeValue: e.target.value })} placeholder="e.g. Floor 2" />
            </>
          )}
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label>From</label>
          <input type="date" value={form.dateFrom} onChange={(e) => setForm({ ...form, dateFrom: e.target.value })} />
        </div>
        <div className="field">
          <label>To</label>
          <input type="date" value={form.dateTo} onChange={(e) => setForm({ ...form, dateTo: e.target.value })} />
        </div>
      </div>
      <div className="field">
        <label>Auditors ({form.auditorIds.length} selected)</label>
        <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 6, padding: '6px 10px' }}>
          {employees.filter((e) => e.status === 'Active').map((e) => (
            <label key={e.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0', cursor: 'pointer' }}>
              <input type="checkbox" checked={form.auditorIds.includes(e.id)} onChange={() => toggleAuditor(e.id)} style={{ width: 'auto' }} />
              {e.name} <span className="small muted">({e.role})</span>
            </label>
          ))}
        </div>
        <div className="field-hint">Auditors can be any active employee — they'll be notified and see this cycle in their Audit Cycles page.</div>
      </div>
      <div className="field-hint">The asset list is snapshotted from the scope when you create the cycle.</div>
    </Modal>
  );
}

/* ---------- Flag (Missing/Damaged) note modal ---------- */
interface FlagModalProps { item: AuditItem; result: AuditResult; onSave: (notes: string) => Promise<void>; onClose: () => void }

function FlagModal({ item, result, onSave, onClose }: FlagModalProps) {
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Mark ${item.asset?.tag} as ${result}`} onClose={onClose}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-danger" disabled={busy}
          onClick={async () => { setBusy(true); await onSave(notes); }}>
          {busy ? 'Saving…' : `Mark ${result}`}
        </button>
      </>}>
      <div className="field">
        <label>Notes (optional)</label>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder={result === 'Missing' ? 'Last seen where? Who checked?' : 'What damage was found?'} />
      </div>
    </Modal>
  );
}

/* ---------- Close confirmation ---------- */
function CloseModal({ audit, onConfirm, onClose }: { audit: AuditDetail; onConfirm: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const c = audit.counts;
  return (
    <Modal title={`Close "${audit.name}"?`} onClose={onClose}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Keep open</button>
        <button className="btn btn-danger" disabled={busy}
          onClick={async () => { setBusy(true); await onConfirm(); }}>
          {busy ? 'Closing…' : 'Close & apply'}
        </button>
      </>}>
      <p style={{ marginBottom: 10 }}>Closing locks the cycle and applies the discrepancy report:</p>
      <table className="data">
        <tbody>
          <tr><td>Verified</td><td><b>{c.verified}</b></td><td className="muted">No change</td></tr>
          <tr><td>Missing</td><td><b style={{ color: 'var(--danger)' }}>{c.missing}</b></td><td className="muted">Asset status → Lost</td></tr>
          <tr><td>Damaged</td><td><b style={{ color: 'var(--amber)' }}>{c.damaged}</b></td><td className="muted">Condition → Poor</td></tr>
          <tr><td>Unchecked</td><td><b>{c.unchecked}</b></td><td className="muted">Left as-is (noted in the log)</td></tr>
        </tbody>
      </table>
    </Modal>
  );
}

/* ---------- Cycle detail ---------- */
interface CycleDetailProps { auditId: string; onBack: () => void; canManage: boolean; refreshList: () => void }

function CycleDetail({ auditId, onBack, canManage, refreshList }: CycleDetailProps) {
  const toast = useToast();
  const [audit, setAudit] = useState<AuditDetail | null>(null);
  const [flagging, setFlagging] = useState<{ item: AuditItem; result: AuditResult } | null>(null); // { item, result }
  const [closing, setClosing] = useState(false);
  const [filter, setFilter] = useState('');

  const load = (): void => {
    auditService.get(auditId).then(setAudit).catch((e) => toast(errMsg(e), 'error'));
  };
  useEffect(load, [auditId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!audit) return <Loading />;
  const open = audit.status === 'Open';
  const c = audit.counts;
  const discrepancies = audit.items.filter((it) => it.result === 'Missing' || it.result === 'Damaged');

  const mark = async (item: AuditItem, result: AuditResult, notes = '') => {
    try {
      await auditService.mark(audit.id, item.assetId, { result, notes });
      if (result !== 'Verified') toast(`${item.asset?.tag} flagged ${result} — discrepancy recorded`);
      setFlagging(null);
      load();
    } catch (e) {
      toast(errMsg(e), 'error');
      setFlagging(null);
    }
  };

  const close = async () => {
    try {
      await auditService.close(audit.id);
      toast(`"${audit.name}" closed — asset statuses updated`);
      setClosing(false);
      load();
      refreshList();
    } catch (e) {
      toast(errMsg(e), 'error');
      setClosing(false);
    }
  };

  const items = filter ? audit.items.filter((it) => (it.result || 'Unchecked') === filter) : audit.items;

  return (
    <>
      <div className="page-head">
        <div>
          <button className="btn btn-ghost btn-sm" onClick={onBack} style={{ marginBottom: 6 }}>← All cycles</button>
          <h1 style={{ display: 'flex', gap: 10, alignItems: 'center' }}>{audit.name} <Badge status={audit.status} /></h1>
          <div className="page-sub">
            {audit.scopeLabel} · {audit.dateFrom ? `${fmtDate(audit.dateFrom)} – ${fmtDate(audit.dateTo)}` : 'No date range'} ·
            auditors: {audit.auditorNames.join(', ')}
          </div>
        </div>
        {canManage && open && (
          <button className="btn btn-danger" onClick={() => setClosing(true)}>Close cycle</button>
        )}
      </div>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))' }}>
        {[
          ['Assets in scope', c.total, 'var(--ink-soft)'],
          ['Verified', c.verified, 'var(--brand)'],
          ['Missing', c.missing, 'var(--danger)'],
          ['Damaged', c.damaged, 'var(--amber)'],
          ['Unchecked', c.unchecked, '#b8b4a5'],
        ].map(([label, value, accent]) => (
          <div className="card kpi" key={label}>
            <div className="kpi-accent" style={{ background: accent }} />
            <div className="kpi-num">{value}</div>
            <div className="kpi-label">{label}</div>
          </div>
        ))}
      </div>

      {discrepancies.length > 0 && (
        <div className="card" style={{ marginBottom: 16, borderLeft: '3px solid var(--danger)' }}>
          <div className="card-pad" style={{ paddingBottom: 8 }}>
            <h3 style={{ fontSize: 15, color: 'var(--danger)' }}>Discrepancy report</h3>
            <div className="small muted">Auto-generated from flagged items{open ? ' — applied to asset records when the cycle closes.' : '.'}</div>
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Asset</th><th>Finding</th><th>Notes</th><th>Flagged by</th></tr></thead>
              <tbody>
                {discrepancies.map((it) => (
                  <tr key={it.assetId}>
                    <td><TagChip tag={it.asset?.tag} /> <span style={{ marginLeft: 6 }}>{it.asset?.name}</span></td>
                    <td><Badge status={it.result} /></td>
                    <td className="muted">{it.notes || '—'}</td>
                    <td className="small muted">{it.checkedByName} · {fmtDateTime(it.checkedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="toolbar">
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All items</option>
          <option>Unchecked</option><option>Verified</option><option>Missing</option><option>Damaged</option>
        </select>
      </div>
      <div className="card table-wrap">
        <table className="data">
          <thead><tr><th>Asset</th><th>Location</th><th>System status</th><th>Audit result</th><th style={{ width: 250 }}></th></tr></thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.assetId}>
                <td><TagChip tag={it.asset?.tag} /> <span style={{ marginLeft: 6 }}>{it.asset?.name}</span></td>
                <td className="muted">{it.asset?.location || '—'}</td>
                <td><Badge status={it.asset?.status} /></td>
                <td>{it.result ? <Badge status={it.result} /> : <span className="muted small">Unchecked</span>}</td>
                <td style={{ textAlign: 'right' }}>
                  {open && (
                    <>
                      <button className="btn btn-ghost btn-sm" onClick={() => mark(it, 'Verified')}>✓ Verified</button>
                      <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }}
                        onClick={() => setFlagging({ item: it, result: 'Missing' })}>Missing</button>
                      <button className="btn btn-ghost btn-sm" style={{ color: 'var(--amber)' }}
                        onClick={() => setFlagging({ item: it, result: 'Damaged' })}>Damaged</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <Empty icon="☑" title="No items match this filter" />}
      </div>

      {flagging && (
        <FlagModal item={flagging.item} result={flagging.result}
          onSave={(notes) => mark(flagging.item, flagging.result, notes)}
          onClose={() => setFlagging(null)} />
      )}
      {closing && <CloseModal audit={audit} onConfirm={close} onClose={() => setClosing(false)} />}
    </>
  );
}

/* ---------- Page ---------- */
export default function AuditsPage() {
  const { hasRole } = useUser();
  const toast = useToast();
  const canManage = hasRole('Admin', 'Asset Manager');

  const [cycles, setCycles] = useState<AuditSummary[] | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = (): void => {
    auditService.list().then(setCycles).catch((e) => toast(errMsg(e), 'error'));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    departmentService.list().then(setDepartments).catch(() => {});
    employeeService.list().then(setEmployees).catch(() => {});
  }, []);

  const progress = (c: AuditSummary) => c.counts.total - c.counts.unchecked;

  if (openId) {
    return <CycleDetail auditId={openId} onBack={() => { setOpenId(null); load(); }}
      canManage={canManage} refreshList={load} />;
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Audit Cycles</h1>
          <div className="page-sub">Structured verification runs — discrepancies become a report, then asset updates.</div>
        </div>
        {canManage && <button className="btn btn-primary" onClick={() => setCreating(true)}>+ New cycle</button>}
      </div>

      {!cycles ? <Loading /> : cycles.length === 0 ? (
        <div className="card"><Empty icon="☑" title="No audit cycles yet"
          hint={canManage ? 'Create one and assign auditors to start verifying assets.' : 'Cycles you are assigned to as an auditor will appear here.'} /></div>
      ) : (
        <div className="card table-wrap">
          <table className="data">
            <thead><tr><th>Cycle</th><th>Scope</th><th>Window</th><th>Auditors</th><th>Progress</th><th>Discrepancies</th><th>Status</th></tr></thead>
            <tbody>
              {cycles.map((c) => (
                <tr key={c.id} className="clickable" onClick={() => setOpenId(c.id)}>
                  <td><b>{c.name}</b></td>
                  <td className="muted">{c.scopeLabel}</td>
                  <td className="mono muted">{c.dateFrom ? `${fmtDate(c.dateFrom)} – ${fmtDate(c.dateTo)}` : '—'}</td>
                  <td className="muted">{c.auditorNames.join(', ')}</td>
                  <td className="mono">{progress(c)}/{c.counts.total}</td>
                  <td>
                    {c.counts.missing + c.counts.damaged > 0
                      ? <b style={{ color: 'var(--danger)' }}>{c.counts.missing + c.counts.damaged}</b>
                      : <span className="muted">0</span>}
                  </td>
                  <td><Badge status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {creating && (
        <CreateModal departments={departments} employees={employees}
          onClose={() => setCreating(false)}
          onDone={() => { setCreating(false); load(); }} />
      )}
    </>
  );
}
