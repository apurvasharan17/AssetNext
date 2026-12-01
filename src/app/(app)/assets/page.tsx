'use client';

import { Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { assetService, categoryService } from '@/lib/api/services';
import { Modal, Badge, TagChip, Empty, Loading, useToast, fmtDate, fmtDateTime, errMsg } from '@/components/ui';
import { useUser } from '@/context/AuthContext';
import type { Asset, AssetHistory, AssetStatus, Category } from '@/types';

const STATUSES: AssetStatus[] = ['Available', 'Allocated', 'Reserved', 'Under Maintenance', 'Lost', 'Retired', 'Disposed'];
const CONDITIONS = ['Excellent', 'Good', 'Fair', 'Poor'];
const MANUAL_STATUSES: AssetStatus[] = ['Available', 'Lost', 'Retired', 'Disposed']; // workflow modules own the rest

const money = (n: number) => (n ? `₹${Number(n).toLocaleString('en-IN')}` : '—');

/* ---------- Register / Edit form ---------- */
type AssetFormState = {
  name: string; categoryId: string; serial: string; acquisitionDate: string; cost: number | string;
  condition: string; location: string; shared: boolean; customValues: Record<string, string>;
  photo: string | null; status?: AssetStatus;
};

interface AssetFormProps { asset?: Asset; categories: Category[]; onDone: () => void; onClose: () => void }

function AssetForm({ asset, categories, onDone, onClose }: AssetFormProps) {
  const toast = useToast();
  const [form, setForm] = useState<AssetFormState>(asset ? {
    name: asset.name, categoryId: asset.categoryId, serial: asset.serial,
    acquisitionDate: asset.acquisitionDate, cost: asset.cost, condition: asset.condition,
    location: asset.location, shared: asset.shared, customValues: { ...(asset.customValues || {}) },
    photo: asset.photo || null, status: asset.status,
  } : {
    name: '', categoryId: '', serial: '', acquisitionDate: '', cost: '',
    condition: 'Good', location: '', shared: false, customValues: {}, photo: null,
  });
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const category = categories.find((c) => c.id === form.categoryId);
  const set = (k: keyof AssetFormState) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });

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
      if (asset) {
        await assetService.update(asset.id, form);
        toast(`${asset.tag} updated`);
      } else {
        const created = await assetService.create(form);
        toast(`Registered as ${created.tag}`);
      }
      onDone();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={asset ? `Edit ${asset.tag}` : 'Register asset'} onClose={onClose} wide
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy || !form.name.trim() || !form.categoryId}>
          {busy ? 'Saving…' : asset ? 'Save changes' : 'Register asset'}
        </button>
      </>}>
      {!asset && <div className="field-hint" style={{ marginBottom: 12 }}>The asset tag (AF-####) is generated automatically on registration.</div>}
      <div className="field-row">
        <div className="field">
          <label>Name</label>
          <input value={form.name} onChange={set('name')} placeholder="e.g. Dell Latitude 7440" autoFocus />
        </div>
        <div className="field">
          <label>Category</label>
          <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value, customValues: {} })}>
            <option value="">— Select —</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>
      {category && category.customFields.length > 0 && (
        <div className="field-row">
          {category.customFields.map((f) => (
            <div className="field" key={f.key}>
              <label>{f.label}</label>
              <input value={form.customValues[f.key] || ''}
                onChange={(e) => setForm({ ...form, customValues: { ...form.customValues, [f.key]: e.target.value } })} />
            </div>
          ))}
        </div>
      )}
      <div className="field-row">
        <div className="field">
          <label>Serial number</label>
          <input value={form.serial} onChange={set('serial')} />
        </div>
        <div className="field">
          <label>Location</label>
          <input value={form.location} onChange={set('location')} placeholder="e.g. HQ — Floor 2" />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label>Acquisition date</label>
          <input type="date" value={form.acquisitionDate} onChange={set('acquisitionDate')} />
        </div>
        <div className="field">
          <label>Acquisition cost (₹)</label>
          <input type="number" min="0" value={form.cost} onChange={set('cost')} />
          <div className="field-hint">Used for rankings and reports only — not linked to accounting.</div>
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label>Condition</label>
          <select value={form.condition} onChange={set('condition')}>
            {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {asset && (
          <div className="field">
            <label>Lifecycle status</label>
            <select value={form.status} onChange={set('status')}>
              {STATUSES.map((s) => (
                <option key={s} disabled={!MANUAL_STATUSES.includes(s) && s !== asset.status}>{s}</option>
              ))}
            </select>
            <div className="field-hint">Allocated, Reserved and Under Maintenance are set by their workflows.</div>
          </div>
        )}
      </div>
      <div className="field">
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
          <input type="checkbox" checked={form.shared} onChange={set('shared')} style={{ width: 'auto' }} />
          Shared / bookable resource (rooms, vehicles, equipment)
        </label>
      </div>
      <div className="field">
        <label>Photo</label>
        {form.photo
          ? <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <img src={form.photo} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--line)' }} />
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { setForm({ ...form, photo: null }); if (fileRef.current) fileRef.current.value = ''; }}>Remove</button>
            </div>
          : <input ref={fileRef} type="file" accept="image/*" onChange={onPhoto} />}
        <div className="field-hint">Optional, up to 1 MB.</div>
      </div>
    </Modal>
  );
}

/* ---------- Detail view with history tabs ---------- */
interface AssetDetailProps { asset: Asset; categories: Category[]; canEdit: boolean; onEdit: () => void; onClose: () => void }

function AssetDetail({ asset, categories, canEdit, onEdit, onClose }: AssetDetailProps) {
  const [tab, setTab] = useState('details');
  const [history, setHistory] = useState<AssetHistory | null>(null);

  useEffect(() => {
    assetService.history(asset.id).then(setHistory).catch(() => setHistory({ allocations: [], maintenance: [] }));
  }, [asset.id]);

  const category = categories.find((c) => c.id === asset.categoryId);

  return (
    <Modal title={<span><TagChip tag={asset.tag} /> {asset.name}</span>} onClose={onClose} wide
      footer={canEdit && <button className="btn btn-primary" onClick={onEdit}>Edit asset</button>}>
      <div className="tabs" style={{ marginBottom: 14 }}>
        <button className={`tab ${tab === 'details' ? 'active' : ''}`} onClick={() => setTab('details')}>Details</button>
        <button className={`tab ${tab === 'alloc' ? 'active' : ''}`} onClick={() => setTab('alloc')}>Allocation history</button>
        <button className={`tab ${tab === 'maint' ? 'active' : ''}`} onClick={() => setTab('maint')}>Maintenance history</button>
      </div>

      {tab === 'details' && (
        <div style={{ display: 'grid', gridTemplateColumns: asset.photo ? '110px 1fr' : '1fr', gap: 16 }}>
          {asset.photo && <img src={asset.photo} alt={asset.name} style={{ width: 110, height: 110, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--line)' }} />}
          <table className="data">
            <tbody>
              <tr><td className="muted">Status</td><td><Badge status={asset.status} /></td></tr>
              <tr><td className="muted">Category</td><td>{category?.name || '—'}</td></tr>
              <tr><td className="muted">Serial</td><td className="mono">{asset.serial || '—'}</td></tr>
              <tr><td className="muted">Location</td><td>{asset.location || '—'}</td></tr>
              <tr><td className="muted">Condition</td><td>{asset.condition}</td></tr>
              <tr><td className="muted">Acquired</td><td>{asset.acquisitionDate ? fmtDate(asset.acquisitionDate) : '—'} · {money(asset.cost)}</td></tr>
              <tr><td className="muted">Bookable</td><td>{asset.shared ? 'Yes — shared resource' : 'No'}</td></tr>
              {category?.customFields?.map((f) => (
                <tr key={f.key}><td className="muted">{f.label}</td><td>{asset.customValues?.[f.key] || '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'alloc' && (!history ? <Loading /> : history.allocations.length === 0
        ? <Empty icon="⇄" title="Never allocated" hint="This asset has no allocation history yet." />
        : <table className="data">
            <thead><tr><th>Holder</th><th>From</th><th>Expected return</th><th>Returned</th></tr></thead>
            <tbody>
              {history.allocations.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.holderName}</b></td>
                  <td className="mono">{fmtDate(a.allocatedAt)}</td>
                  <td className="mono">{fmtDate(a.expectedReturn)}</td>
                  <td>{a.returnedAt ? <span className="mono">{fmtDate(a.returnedAt)}</span> : <Badge status="Active" />}</td>
                </tr>
              ))}
            </tbody>
          </table>)}

      {tab === 'maint' && (!history ? <Loading /> : history.maintenance.length === 0
        ? <Empty icon="✚" title="No maintenance recorded" />
        : <table className="data">
            <thead><tr><th>Issue</th><th>Raised by</th><th>When</th><th>Status</th></tr></thead>
            <tbody>
              {history.maintenance.map((m) => (
                <tr key={m.id}>
                  <td>{m.issue}</td>
                  <td>{m.raisedByName}</td>
                  <td className="mono">{fmtDateTime(m.createdAt)}</td>
                  <td><Badge status={m.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>)}
    </Modal>
  );
}

/* ---------- Page ---------- */
export default function AssetsPage() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={<Loading />}>
      <Assets />
    </Suspense>
  );
}

function Assets() {
  const { hasRole } = useUser();
  const toast = useToast();
  const searchParams = useSearchParams();
  const router = useRouter();
  const canEdit = hasRole('Admin', 'Asset Manager');

  const [assets, setAssets] = useState<Asset[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filters, setFilters] = useState({ query: '', categoryId: '', status: '', shared: '' });
  const [registering, setRegistering] = useState(false);
  const [selected, setSelected] = useState<Asset | null>(null);
  const [editing, setEditing] = useState<Asset | null>(null);

  const load = () => assetService.list(filters).then(setAssets).catch((e) => toast(errMsg(e), 'error'));

  useEffect(() => { categoryService.list().then(setCategories).catch(() => {}); }, []);
  useEffect(() => {
    const t = setTimeout(load, filters.query ? 250 : 0); // debounce typing
    return () => clearTimeout(t);
  }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dashboard quick action: /assets?new=1
  useEffect(() => {
    if (searchParams.get('new') === '1' && canEdit) {
      setRegistering(true);
      router.replace('/assets');
    }
  }, [searchParams, canEdit, router]);

  const catName = (id: string) => categories.find((c) => c.id === id)?.name || '—';
  const counts = useMemo(() => assets?.length ?? 0, [assets]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Asset Directory</h1>
          <div className="page-sub">Every registered asset, its lifecycle state, and its history.</div>
        </div>
        {canEdit && <button className="btn btn-primary" onClick={() => setRegistering(true)}>+ Register asset</button>}
      </div>

      <div className="toolbar">
        <input type="search" placeholder="Search tag, name, serial or location…" style={{ width: 280 }}
          value={filters.query} onChange={(e) => setFilters({ ...filters, query: e.target.value })} />
        <select value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="small" style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={filters.shared === 'true'}
            onChange={(e) => setFilters({ ...filters, shared: e.target.checked ? 'true' : '' })} />
          Bookable only
        </label>
        <div className="spacer" />
        <div className="small muted">{counts} asset{counts === 1 ? '' : 's'}</div>
      </div>

      {!assets ? <Loading /> : assets.length === 0 ? (
        <div className="card">
          <Empty icon="▤" title="No assets match"
            hint={canEdit ? 'Adjust the filters, or register a new asset.' : 'Try adjusting the filters.'} />
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="data">
            <thead>
              <tr><th>Tag</th><th>Asset</th><th>Category</th><th>Serial</th><th>Location</th><th>Status</th><th>Bookable</th></tr>
            </thead>
            <tbody>
              {assets.map((a) => (
                <tr key={a.id} className="clickable" onClick={() => setSelected(a)}>
                  <td><TagChip tag={a.tag} /></td>
                  <td><b>{a.name}</b></td>
                  <td>{catName(a.categoryId)}</td>
                  <td className="mono muted">{a.serial || '—'}</td>
                  <td>{a.location || '—'}</td>
                  <td><Badge status={a.status} /></td>
                  <td className="muted">{a.shared ? 'Yes' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {registering && (
        <AssetForm categories={categories} onClose={() => setRegistering(false)}
          onDone={() => { setRegistering(false); load(); }} />
      )}
      {selected && !editing && (
        <AssetDetail asset={selected} categories={categories} canEdit={canEdit}
          onEdit={() => setEditing(selected)} onClose={() => setSelected(null)} />
      )}
      {editing && (
        <AssetForm asset={editing} categories={categories}
          onClose={() => setEditing(null)}
          onDone={() => { setEditing(null); setSelected(null); load(); }} />
      )}
    </>
  );
}
