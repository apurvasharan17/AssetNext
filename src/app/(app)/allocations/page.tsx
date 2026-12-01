'use client';

import { useEffect, useMemo, useState } from 'react';
import { allocationService, transferService, assetService, employeeService, departmentService } from '@/lib/api/services';
import { ApiError } from '@/lib/api/client';
import { Modal, Badge, TagChip, Empty, Loading, useToast, fmtDate, errMsg } from '@/components/ui';
import { useUser } from '@/context/AuthContext';
import type { Allocation, Asset, Department, Transfer, User } from '@/types';

const isOverdue = (a: Allocation) => a.status === 'Active' && a.expectedReturn && new Date(a.expectedReturn) < new Date();

/* ---------- Allocate modal (with the conflict rule UX) ---------- */
interface AllocateModalProps {
  assets: Asset[]; employees: User[]; departments: Department[];
  onDone: () => void; onClose: () => void; presetAssetId?: string;
}
type AllocForm = { assetId: string; holderType: 'employee' | 'department'; holderId: string; expectedReturn: string };

function AllocateModal({ assets, employees, departments, onDone, onClose, presetAssetId }: AllocateModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<AllocForm>({ assetId: presetAssetId || '', holderType: 'employee', holderId: '', expectedReturn: '' });
  const [conflict, setConflict] = useState<string | null>(null); // message from a 409
  const [busy, setBusy] = useState(false);

  const asset = assets.find((a) => a.id === form.assetId);
  const holders: { id: string; name: string }[] = form.holderType === 'employee'
    ? employees.filter((e) => e.status === 'Active')
    : departments.filter((d) => d.status === 'Active');

  const save = async () => {
    setBusy(true);
    setConflict(null);
    try {
      await allocationService.create(form);
      toast(`${asset?.tag || 'Asset'} allocated`);
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setConflict(errMsg(e));
      else toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const requestTransfer = async () => {
    if (form.holderType !== 'employee') return toast('Transfers go to an employee — pick one above.', 'error');
    setBusy(true);
    try {
      await transferService.create({ assetId: form.assetId, toHolderId: form.holderId });
      toast('Transfer request raised — awaiting approval');
      onDone();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Allocate asset" onClose={onClose}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy || !form.assetId || !form.holderId}>
          {busy ? 'Working…' : 'Allocate'}
        </button>
      </>}>
      <div className="field">
        <label>Asset</label>
        <select value={form.assetId} onChange={(e) => { setForm({ ...form, assetId: e.target.value }); setConflict(null); }} autoFocus>
          <option value="">— Select —</option>
          {assets.filter((a) => !['Retired', 'Disposed', 'Lost'].includes(a.status)).map((a) => (
            <option key={a.id} value={a.id}>
              {a.tag} — {a.name}{a.status !== 'Available' ? ` (${a.status})` : ''}
            </option>
          ))}
        </select>
        {asset && asset.status !== 'Available' && !conflict && (
          <div className="field-hint" style={{ color: 'var(--amber)' }}>
            This asset is {asset.status} — allocating it will be blocked.
          </div>
        )}
      </div>
      <div className="field-row">
        <div className="field">
          <label>Allocate to</label>
          <select value={form.holderType} onChange={(e) => setForm({ ...form, holderType: e.target.value as AllocForm['holderType'], holderId: '' })}>
            <option value="employee">Employee</option>
            <option value="department">Department</option>
          </select>
        </div>
        <div className="field">
          <label>{form.holderType === 'employee' ? 'Employee' : 'Department'}</label>
          <select value={form.holderId} onChange={(e) => setForm({ ...form, holderId: e.target.value })}>
            <option value="">— Select —</option>
            {holders.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label>Expected return date (optional)</label>
        <input type="date" value={form.expectedReturn} onChange={(e) => setForm({ ...form, expectedReturn: e.target.value })} />
        <div className="field-hint">Past-due allocations are flagged on the dashboard automatically.</div>
      </div>

      {conflict && (
        <div className="demo-box" style={{ background: 'var(--danger-soft)' }}>
          <b style={{ color: 'var(--danger)' }}>Allocation blocked</b>
          {conflict}
          <div style={{ marginTop: 10 }}>
            <button className="btn btn-outline btn-sm" onClick={requestTransfer} disabled={busy || !form.holderId}>
              Raise transfer request instead
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ---------- Return modal ---------- */
interface AllocModalProps { alloc: Allocation; onDone: () => void; onClose: () => void }

function ReturnModal({ alloc, onDone, onClose }: AllocModalProps) {
  const toast = useToast();
  const [notes, setNotes] = useState('');
  const [condition, setCondition] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await allocationService.markReturned(alloc.id, { checkinNotes: notes, condition: condition || undefined });
      toast(`${alloc.asset?.tag} checked in — back to Available`);
      onDone();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Return ${alloc.asset?.tag}`} onClose={onClose}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Mark returned'}</button>
      </>}>
      <div className="small muted" style={{ marginBottom: 12 }}>
        {alloc.asset?.name} · held by <b>{alloc.holderName}</b> since {fmtDate(alloc.allocatedAt)}
      </div>
      <div className="field">
        <label>Condition check-in notes</label>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Minor scratch on lid, charger included" />
      </div>
      <div className="field">
        <label>Update condition (optional)</label>
        <select value={condition} onChange={(e) => setCondition(e.target.value)}>
          <option value="">Keep current</option>
          {['Excellent', 'Good', 'Fair', 'Poor'].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
    </Modal>
  );
}

/* ---------- Transfer request modal (from an allocation row) ---------- */
function TransferModal({ alloc, employees, onDone, onClose }: AllocModalProps & { employees: User[] }) {
  const toast = useToast();
  const [toHolderId, setToHolderId] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await transferService.create({ assetId: alloc.assetId, toHolderId });
      toast('Transfer request raised — awaiting approval');
      onDone();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Transfer ${alloc.asset?.tag}`} onClose={onClose}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy || !toHolderId}>
          {busy ? 'Requesting…' : 'Request transfer'}
        </button>
      </>}>
      <div className="small muted" style={{ marginBottom: 12 }}>
        Currently held by <b>{alloc.holderName}</b>. Approval by an Asset Manager or Department Head
        re-allocates it automatically.
      </div>
      <div className="field">
        <label>Transfer to</label>
        <select value={toHolderId} onChange={(e) => setToHolderId(e.target.value)} autoFocus>
          <option value="">— Select employee —</option>
          {employees.filter((e) => e.status === 'Active' && e.id !== alloc.holderId).map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
      </div>
    </Modal>
  );
}

/* ---------- Page ---------- */
export default function AllocationsPage() {
  const { user, hasRole } = useUser();
  const toast = useToast();
  const canManage = hasRole('Admin', 'Asset Manager');
  const canDecide = hasRole('Admin', 'Asset Manager', 'Department Head');

  const [tab, setTab] = useState('allocations');
  const [allocations, setAllocations] = useState<Allocation[] | null>(null);
  const [transfers, setTransfers] = useState<Transfer[] | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [statusFilter, setStatusFilter] = useState('Active');
  const [allocating, setAllocating] = useState(false);
  const [returning, setReturning] = useState<Allocation | null>(null);
  const [transferring, setTransferring] = useState<Allocation | null>(null);
  const [deciding, setDeciding] = useState<string | null>(null); // transfer id in flight

  const load = (): void => {
    allocationService.list(statusFilter === 'All' ? {} : { status: statusFilter })
      .then(setAllocations).catch((e) => toast(errMsg(e), 'error'));
    transferService.list().then(setTransfers).catch(() => setTransfers([]));
  };

  useEffect(load, [statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    assetService.list().then(setAssets).catch(() => {});
    employeeService.list().then(setEmployees).catch(() => {});
    departmentService.list().then(setDepartments).catch(() => {});
  }, []);

  const decide = async (t: Transfer, action: 'approve' | 'reject') => {
    setDeciding(t.id);
    try {
      await (action === 'approve' ? transferService.approve(t.id) : transferService.reject(t.id));
      toast(action === 'approve' ? `Transfer approved — ${t.asset?.tag} re-allocated` : 'Transfer rejected');
      load();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setDeciding(null);
    }
  };

  const pendingCount = useMemo(() => transfers?.filter((t) => t.status === 'Requested').length ?? 0, [transfers]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Allocation & Transfer</h1>
          <div className="page-sub">Who holds what — with conflict rules enforced by the server.</div>
        </div>
        {canManage && <button className="btn btn-primary" onClick={() => setAllocating(true)}>+ Allocate asset</button>}
      </div>

      <div className="tabs">
        <button className={`tab ${tab === 'allocations' ? 'active' : ''}`} onClick={() => setTab('allocations')}>Allocations</button>
        <button className={`tab ${tab === 'transfers' ? 'active' : ''}`} onClick={() => setTab('transfers')}>
          Transfer requests{pendingCount > 0 && ` (${pendingCount})`}
        </button>
      </div>

      {tab === 'allocations' && (
        <>
          <div className="toolbar">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="Active">Active</option>
              <option value="Returned">Returned</option>
              <option value="All">All</option>
            </select>
          </div>
          {!allocations ? <Loading /> : allocations.length === 0 ? (
            <div className="card"><Empty icon="⇄" title="No allocations here" hint={canManage ? 'Allocate an available asset to get started.' : undefined} /></div>
          ) : (
            <div className="card table-wrap">
              <table className="data">
                <thead><tr><th>Asset</th><th>Held by</th><th>Allocated</th><th>Expected return</th><th>Status</th><th style={{ width: 190 }}></th></tr></thead>
                <tbody>
                  {allocations.map((a) => (
                    <tr key={a.id}>
                      <td><TagChip tag={a.asset?.tag} /> <span style={{ marginLeft: 6 }}>{a.asset?.name}</span></td>
                      <td><b>{a.holderName}</b>{a.holderType === 'department' && <span className="small muted"> (dept.)</span>}</td>
                      <td className="mono muted">{fmtDate(a.allocatedAt)}</td>
                      <td className="mono" style={isOverdue(a) ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>
                        {fmtDate(a.expectedReturn)}
                      </td>
                      <td>{isOverdue(a) ? <Badge status="Overdue" /> : <Badge status={a.status} />}</td>
                      <td style={{ textAlign: 'right' }}>
                        {a.status === 'Active' && (
                          <>
                            {(a.holderId === user.id || canDecide) && (
                              <button className="btn btn-ghost btn-sm" onClick={() => setTransferring(a)}>Transfer</button>
                            )}
                            {canManage && (
                              <button className="btn btn-ghost btn-sm" onClick={() => setReturning(a)}>Return</button>
                            )}
                          </>
                        )}
                        {a.status === 'Returned' && a.checkinNotes && (
                          <span className="small muted" title={a.checkinNotes}>✎ {a.checkinNotes.slice(0, 24)}{a.checkinNotes.length > 24 ? '…' : ''}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'transfers' && (!transfers ? <Loading /> : transfers.length === 0 ? (
        <div className="card"><Empty icon="⇄" title="No transfer requests" hint="Raise one from an allocated asset, or when an allocation is blocked." /></div>
      ) : (
        <div className="card table-wrap">
          <table className="data">
            <thead><tr><th>Asset</th><th>From</th><th>To</th><th>Requested by</th><th>Status</th><th style={{ width: 170 }}></th></tr></thead>
            <tbody>
              {transfers.map((t) => (
                <tr key={t.id}>
                  <td><TagChip tag={t.asset?.tag} /> <span style={{ marginLeft: 6 }}>{t.asset?.name}</span></td>
                  <td>{t.fromName}</td>
                  <td><b>{t.toName}</b></td>
                  <td className="muted">{t.requestedByName}</td>
                  <td><Badge status={t.status} /></td>
                  <td style={{ textAlign: 'right' }}>
                    {t.status === 'Requested' && canDecide && (
                      <>
                        <button className="btn btn-primary btn-sm" style={{ marginRight: 6 }}
                          disabled={deciding === t.id} onClick={() => decide(t, 'approve')}>Approve</button>
                        <button className="btn btn-outline btn-sm"
                          disabled={deciding === t.id} onClick={() => decide(t, 'reject')}>Reject</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {allocating && (
        <AllocateModal assets={assets} employees={employees} departments={departments}
          onClose={() => setAllocating(false)}
          onDone={() => { setAllocating(false); load(); assetService.list().then(setAssets).catch(() => {}); }} />
      )}
      {returning && (
        <ReturnModal alloc={returning} onClose={() => setReturning(null)}
          onDone={() => { setReturning(null); load(); assetService.list().then(setAssets).catch(() => {}); }} />
      )}
      {transferring && (
        <TransferModal alloc={transferring} employees={employees} onClose={() => setTransferring(null)}
          onDone={() => { setTransferring(null); load(); }} />
      )}
    </>
  );
}
