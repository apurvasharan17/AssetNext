'use client';

import { Suspense, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { maintenanceService, assetService } from '@/lib/api/services';
import { Modal, Badge, TagChip, Empty, Loading, useToast, fmtDateTime, errMsg } from '@/components/ui';
import { useUser } from '@/context/AuthContext';
import type { Asset, MaintenanceRequest, Priority } from '@/types';

const WORKFLOW = ['Pending', 'Approved', 'Technician Assigned', 'In Progress', 'Resolved'];
const PRIORITY_COLOR: Record<Priority, string> = { High: 'red', Medium: 'amber', Low: 'gray' };

/* ---------- Raise request ---------- */
function RaiseModal({ assets, onDone, onClose }: { assets: Asset[]; onDone: () => void; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState<{ assetId: string; issue: string; priority: Priority; photo: string | null }>({ assetId: '', issue: '', priority: 'Medium', photo: null });
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) return toast('Photo must be under 1 MB', 'error');
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, photo: reader.result as string }));
    reader.readAsDataURL(file);
  };

  const save = async () => {
    setBusy(true);
    try {
      await maintenanceService.create(form);
      toast('Request raised — awaiting Asset Manager approval');
      onDone();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Raise maintenance request" onClose={onClose}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy || !form.assetId || !form.issue.trim()}>
          {busy ? 'Raising…' : 'Raise request'}
        </button>
      </>}>
      <div className="field">
        <label>Asset</label>
        <select value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })} autoFocus>
          <option value="">— Select —</option>
          {assets.filter((a) => !['Retired', 'Disposed'].includes(a.status)).map((a) => (
            <option key={a.id} value={a.id}>{a.tag} — {a.name}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label>Describe the issue</label>
        <textarea rows={3} value={form.issue} onChange={(e) => setForm({ ...form, issue: e.target.value })}
          placeholder="What's wrong, since when, how often?" />
      </div>
      <div className="field-row">
        <div className="field">
          <label>Priority</label>
          <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}>
            <option>Low</option><option>Medium</option><option>High</option>
          </select>
        </div>
        <div className="field">
          <label>Photo (optional)</label>
          {form.photo
            ? <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <img src={form.photo} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--line)' }} />
                <button type="button" className="btn btn-outline btn-sm" onClick={() => { setForm({ ...form, photo: null }); if (fileRef.current) fileRef.current.value = ''; }}>Remove</button>
              </div>
            : <input ref={fileRef} type="file" accept="image/*" onChange={onPhoto} />}
        </div>
      </div>
      <div className="field-hint">Work only starts after approval — the asset flips to Under Maintenance at that point, not now.</div>
    </Modal>
  );
}

/* ---------- Small input modals for workflow actions ---------- */
interface ReqModalProps { req: MaintenanceRequest; onDone: () => void; onClose: () => void }

function AssignModal({ req, onDone, onClose }: ReqModalProps) {
  const toast = useToast();
  const [technician, setTechnician] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await maintenanceService.act(req.id, 'assign', { technician });
      toast(`Technician assigned to ${req.asset?.tag}`);
      onDone();
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Assign technician — ${req.asset?.tag}`} onClose={onClose}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy || !technician.trim()}>{busy ? 'Assigning…' : 'Assign'}</button>
      </>}>
      <div className="field">
        <label>Technician / vendor</label>
        <input value={technician} onChange={(e) => setTechnician(e.target.value)} placeholder="e.g. CityTech Services" autoFocus />
      </div>
    </Modal>
  );
}

function ResolveModal({ req, onDone, onClose }: ReqModalProps) {
  const toast = useToast();
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await maintenanceService.act(req.id, 'resolve', { resolutionNotes: notes });
      toast(`${req.asset?.tag} resolved — back in circulation`);
      onDone();
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Resolve — ${req.asset?.tag}`} onClose={onClose}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Resolving…' : 'Mark resolved'}</button>
      </>}>
      <div className="field">
        <label>Resolution notes (optional)</label>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What was fixed or replaced" />
      </div>
      <div className="field-hint">The asset returns to Allocated if someone still holds it, otherwise Available.</div>
    </Modal>
  );
}

/* ---------- Detail view ---------- */
function DetailModal({ req, onClose }: Omit<ReqModalProps, 'onDone'>) {
  const steps = [
    { label: 'Raised', at: req.createdAt, done: true },
    { label: req.status === 'Rejected' ? 'Rejected' : 'Approved', at: req.decidedAt, done: !!req.decidedAt },
    ...(req.status === 'Rejected' ? [] : [
      { label: req.technician ? `Assigned — ${req.technician}` : 'Technician assigned', done: WORKFLOW.indexOf(req.status) >= 2 },
      { label: 'In progress', done: WORKFLOW.indexOf(req.status) >= 3 },
      { label: 'Resolved', at: req.resolvedAt, done: req.status === 'Resolved' },
    ]),
  ];
  return (
    <Modal title={<span><TagChip tag={req.asset?.tag} /> {req.asset?.name}</span>} onClose={onClose} wide>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        <Badge status={req.status} />
        <span className={`badge ${PRIORITY_COLOR[req.priority]}`}>{req.priority} priority</span>
        <span className="small muted">raised by {req.raisedByName} · {fmtDateTime(req.createdAt)}</span>
      </div>
      <div className="card-pad" style={{ background: '#fbfaf6', borderRadius: 8, padding: 12, marginBottom: 14 }}>
        {req.issue}
      </div>
      {req.photo && <img src={req.photo} alt="Issue" style={{ maxWidth: 220, borderRadius: 8, border: '1px solid var(--line)', marginBottom: 14 }} />}
      <table className="data">
        <tbody>
          {steps.map((s, i) => (
            <tr key={i}>
              <td style={{ width: 30 }}>{s.done ? '●' : <span className="muted">○</span>}</td>
              <td style={{ fontWeight: s.done ? 600 : 400, color: s.done ? 'var(--ink)' : 'var(--muted)' }}>{s.label}</td>
              <td className="mono muted">{s.at ? fmtDateTime(s.at) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {req.resolutionNotes && (
        <div className="field-hint" style={{ marginTop: 10 }}><b>Resolution:</b> {req.resolutionNotes}</div>
      )}
    </Modal>
  );
}

/* ---------- Page ---------- */
export default function MaintenancePage() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={<Loading />}>
      <Maintenance />
    </Suspense>
  );
}

function Maintenance() {
  const { hasRole } = useUser();
  const toast = useToast();
  const canAct = hasRole('Admin', 'Asset Manager');
  const searchParams = useSearchParams();
  const router = useRouter();

  const [requests, setRequests] = useState<MaintenanceRequest[] | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [raising, setRaising] = useState(false);
  const [assigning, setAssigning] = useState<MaintenanceRequest | null>(null);
  const [resolving, setResolving] = useState<MaintenanceRequest | null>(null);
  const [detail, setDetail] = useState<MaintenanceRequest | null>(null);
  const [acting, setActing] = useState<string | null>(null);

  const load = (): void => {
    maintenanceService.list(statusFilter ? { status: statusFilter } : {})
      .then(setRequests).catch((e) => toast(errMsg(e), 'error'));
  };
  useEffect(load, [statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { assetService.list().then(setAssets).catch(() => {}); }, []);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setRaising(true);
      router.replace('/maintenance');
    }
  }, [searchParams, router]);

  const act = async (req: MaintenanceRequest, action: 'approve' | 'reject' | 'start') => {
    setActing(req.id + action);
    try {
      await maintenanceService.act(req.id, action);
      const msg = {
        approve: `Approved — ${req.asset?.tag} is now Under Maintenance`,
        reject: 'Request rejected',
        start: 'Work started',
      }[action];
      toast(msg);
      load();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setActing(null);
    }
  };

  const reload = () => { load(); assetService.list().then(setAssets).catch(() => {}); };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Maintenance Management</h1>
          <div className="page-sub">Repairs are approved before work starts — asset status follows automatically.</div>
        </div>
        <button className="btn btn-primary" onClick={() => setRaising(true)}>+ Raise request</button>
      </div>

      <div className="toolbar">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {[...WORKFLOW, 'Rejected'].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {!requests ? <Loading /> : requests.length === 0 ? (
        <div className="card"><Empty icon="✚" title="No maintenance requests" hint="Raise one when an asset needs repair." /></div>
      ) : (
        <div className="card table-wrap">
          <table className="data">
            <thead><tr><th>Asset</th><th>Issue</th><th>Priority</th><th>Raised by</th><th>Status</th><th style={{ width: 210 }}></th></tr></thead>
            <tbody>
              {requests.map((m) => (
                <tr key={m.id} className="clickable" onClick={() => setDetail(m)}>
                  <td><TagChip tag={m.asset?.tag} /> <span style={{ marginLeft: 6 }}>{m.asset?.name}</span></td>
                  <td className="muted">{m.issue.slice(0, 44)}{m.issue.length > 44 ? '…' : ''}{m.photo ? ' 📎' : ''}</td>
                  <td><span className={`badge ${PRIORITY_COLOR[m.priority]}`}>{m.priority}</span></td>
                  <td>{m.raisedByName}</td>
                  <td><Badge status={m.status} /></td>
                  <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                    {canAct && m.status === 'Pending' && (
                      <>
                        <button className="btn btn-primary btn-sm" style={{ marginRight: 6 }}
                          disabled={acting === m.id + 'approve'} onClick={() => act(m, 'approve')}>Approve</button>
                        <button className="btn btn-outline btn-sm"
                          disabled={acting === m.id + 'reject'} onClick={() => act(m, 'reject')}>Reject</button>
                      </>
                    )}
                    {canAct && m.status === 'Approved' && (
                      <button className="btn btn-outline btn-sm" onClick={() => setAssigning(m)}>Assign technician</button>
                    )}
                    {canAct && m.status === 'Technician Assigned' && (
                      <button className="btn btn-outline btn-sm" disabled={acting === m.id + 'start'}
                        onClick={() => act(m, 'start')}>Start work</button>
                    )}
                    {canAct && ['In Progress', 'Technician Assigned'].includes(m.status) && (
                      <button className="btn btn-primary btn-sm" style={{ marginLeft: 6 }}
                        onClick={() => setResolving(m)}>Resolve</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {raising && (
        <RaiseModal assets={assets} onClose={() => setRaising(false)}
          onDone={() => { setRaising(false); reload(); }} />
      )}
      {assigning && (
        <AssignModal req={assigning} onClose={() => setAssigning(null)}
          onDone={() => { setAssigning(null); reload(); }} />
      )}
      {resolving && (
        <ResolveModal req={resolving} onClose={() => setResolving(null)}
          onDone={() => { setResolving(null); reload(); }} />
      )}
      {detail && <DetailModal req={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
