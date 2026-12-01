'use client';

import { useEffect, useMemo, useState } from 'react';
import { departmentService, categoryService, employeeService } from '@/lib/api/services';
import { Modal, Badge, Empty, Loading, useToast, fmtDate, errMsg } from '@/components/ui';
import { useUser } from '@/context/AuthContext';
import { RequireRole } from '@/components/guards';
import type { ActiveStatus, Category, CustomField, Department, Role, User } from '@/types';

type DeptForm = { name: string; headId: string; parentId: string; status: ActiveStatus };
type CatForm = { name: string; description: string; customFields: CustomField[] };
type EmpForm = { role: Role; departmentId: string; status: ActiveStatus };

/* =============== Tab A — Departments =============== */
function DepartmentsTab({ departments, employees, reload }: { departments: Department[]; employees: User[]; reload: () => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<Department> | null>(null); // null | {} (new) | dept
  const [form, setForm] = useState<DeptForm>({ name: '', headId: '', parentId: '', status: 'Active' });
  const [busy, setBusy] = useState(false);

  const open = (dept: Department | null) => {
    setEditing(dept || {});
    setForm(dept ? { name: dept.name, headId: dept.headId || '', parentId: dept.parentId || '', status: dept.status } : { name: '', headId: '', parentId: '', status: 'Active' });
  };

  const save = async () => {
    setBusy(true);
    try {
      const payload = { name: form.name, headId: form.headId || null, parentId: form.parentId || null, status: form.status };
      if (editing?.id) {
        await departmentService.update(editing.id, payload);
        toast('Department updated');
      } else {
        await departmentService.create(payload);
        toast('Department created');
      }
      setEditing(null);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (d: Department) => {
    try {
      await departmentService.update(d.id, { status: d.status === 'Active' ? 'Inactive' : 'Active' });
      toast(d.status === 'Active' ? `"${d.name}" deactivated` : `"${d.name}" reactivated`);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  const nameOf = (id: string | null) => employees.find((e) => e.id === id)?.name || '—';
  const deptName = (id: string | null) => departments.find((d) => d.id === id)?.name || '—';

  return (
    <>
      <div className="toolbar">
        <div className="small muted">{departments.length} departments</div>
        <div className="spacer" />
        <button className="btn btn-primary btn-sm" onClick={() => open(null)}>+ New department</button>
      </div>
      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr><th>Department</th><th>Head</th><th>Parent</th><th>Status</th><th>Created</th><th style={{ width: 150 }}></th></tr>
          </thead>
          <tbody>
            {departments.map((d) => (
              <tr key={d.id}>
                <td><b>{d.name}</b></td>
                <td>{nameOf(d.headId)}</td>
                <td>{d.parentId ? deptName(d.parentId) : <span className="muted">—</span>}</td>
                <td><Badge status={d.status} /></td>
                <td className="mono muted">{fmtDate(d.createdAt)}</td>
                <td style={{ textAlign: 'right' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => open(d)}>Edit</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => toggleStatus(d)}>
                    {d.status === 'Active' ? 'Deactivate' : 'Reactivate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing !== null && (
        <Modal title={editing.id ? 'Edit department' : 'New department'} onClose={() => setEditing(null)}
          footer={<>
            <button className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={save} disabled={busy || !form.name?.trim()}>
              {busy ? 'Saving…' : editing.id ? 'Save changes' : 'Create department'}
            </button>
          </>}>
          <div className="field">
            <label>Name</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          </div>
          <div className="field">
            <label>Department Head</label>
            <select value={form.headId} onChange={(e) => setForm({ ...form, headId: e.target.value })}>
              <option value="">— None —</option>
              {employees.filter((e) => e.status === 'Active').map((e) => (
                <option key={e.id} value={e.id}>{e.name} ({e.role})</option>
              ))}
            </select>
            <div className="field-hint">Assigning a head here doesn't change their role — promote them in the Employee Directory.</div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Parent department</label>
              <select value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })}>
                <option value="">— None (top level) —</option>
                {departments.filter((d) => d.id !== editing.id).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ActiveStatus })}>
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

/* =============== Tab B — Asset Categories =============== */
function CategoriesTab({ categories, reload }: { categories: Category[]; reload: () => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const [form, setForm] = useState<CatForm>({ name: '', description: '', customFields: [] });
  const [busy, setBusy] = useState(false);

  const open = (cat: Category | null) => {
    setEditing(cat || {});
    setForm(cat
      ? { name: cat.name, description: cat.description, customFields: [...cat.customFields] }
      : { name: '', description: '', customFields: [] });
  };

  const save = async () => {
    setBusy(true);
    try {
      const payload = {
        name: form.name,
        description: form.description,
        customFields: form.customFields.filter((f) => f.label.trim()),
      };
      if (editing?.id) {
        await categoryService.update(editing.id, payload);
        toast('Category updated');
      } else {
        await categoryService.create(payload);
        toast('Category created');
      }
      setEditing(null);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const setField = (i: number, label: string) => {
    const next = [...form.customFields];
    next[i] = { key: label.replace(/\W+/g, '_').toLowerCase() || `field_${i}`, label };
    setForm({ ...form, customFields: next });
  };

  return (
    <>
      <div className="toolbar">
        <div className="small muted">{categories.length} categories</div>
        <div className="spacer" />
        <button className="btn btn-primary btn-sm" onClick={() => open(null)}>+ New category</button>
      </div>
      <div className="card table-wrap">
        <table className="data">
          <thead><tr><th>Category</th><th>Description</th><th>Category-specific fields</th><th style={{ width: 80 }}></th></tr></thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b></td>
                <td className="muted">{c.description || '—'}</td>
                <td>
                  {c.customFields.length
                    ? c.customFields.map((f) => <span key={f.key} className="badge gray" style={{ marginRight: 6 }}>{f.label}</span>)
                    : <span className="muted">None</span>}
                </td>
                <td style={{ textAlign: 'right' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => open(c)}>Edit</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing !== null && (
        <Modal title={editing.id ? 'Edit category' : 'New category'} onClose={() => setEditing(null)}
          footer={<>
            <button className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={save} disabled={busy || !form.name?.trim()}>
              {busy ? 'Saving…' : editing.id ? 'Save changes' : 'Create category'}
            </button>
          </>}>
          <div className="field">
            <label>Name</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Electronics" autoFocus />
          </div>
          <div className="field">
            <label>Description</label>
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What belongs in this category" />
          </div>
          <div className="field">
            <label>Category-specific fields</label>
            <div className="field-hint" style={{ marginBottom: 8 }}>
              Extra details captured when registering assets in this category — e.g. "Warranty (months)" for Electronics.
            </div>
            {form.customFields.map((f, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <input value={f.label} onChange={(e) => setField(i, e.target.value)} placeholder="Field label" />
                <button type="button" className="btn btn-outline btn-sm"
                  onClick={() => setForm({ ...form, customFields: form.customFields.filter((_, j) => j !== i) })}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost btn-sm"
              onClick={() => setForm({ ...form, customFields: [...form.customFields, { key: '', label: '' }] })}>
              + Add field
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

/* =============== Tab C — Employee Directory =============== */
interface EmployeesTabProps { employees: User[]; departments: Department[]; reload: () => void; currentUserId: string }

function EmployeesTab({ employees, departments, reload, currentUserId }: EmployeesTabProps) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<EmpForm>({ role: 'Employee', departmentId: '', status: 'Active' });
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) => e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q));
  }, [employees, query]);

  const open = (emp: User) => {
    setEditing(emp);
    setForm({ role: emp.role, departmentId: emp.departmentId || '', status: emp.status });
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await employeeService.update(editing.id, {
        role: form.role,
        departmentId: form.departmentId || null,
        status: form.status,
      });
      toast(form.role !== editing.role ? `${editing.name} is now ${form.role}` : 'Employee updated');
      setEditing(null);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const deptName = (id: string | null) => departments.find((d) => d.id === id)?.name || '—';
  const roleColor: Record<Role, string> = { Admin: 'red', 'Asset Manager': 'violet', 'Department Head': 'blue', Employee: 'gray' };

  return (
    <>
      <div className="toolbar">
        <input type="search" placeholder="Search name or email…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 260 }} />
        <div className="small muted">{filtered.length} of {employees.length} people</div>
        <div className="spacer" />
        <div className="small muted">Roles are assigned only here — signup never grants them.</div>
      </div>
      <div className="card table-wrap">
        <table className="data">
          <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Role</th><th>Status</th><th style={{ width: 130 }}></th></tr></thead>
          <tbody>
            {filtered.map((e) => (
              <tr key={e.id}>
                <td><b>{e.name}</b>{e.id === currentUserId && <span className="small muted"> (you)</span>}</td>
                <td className="mono muted">{e.email}</td>
                <td>{deptName(e.departmentId)}</td>
                <td><span className={`badge ${roleColor[e.role]}`}>{e.role}</span></td>
                <td><Badge status={e.status} /></td>
                <td style={{ textAlign: 'right' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => open(e)}>Manage</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <Empty icon="◎" title="No matching employees" hint="Try a different name or email." />}
      </div>

      {editing && (
        <Modal title={`Manage ${editing.name}`} onClose={() => setEditing(null)}
          footer={<>
            <button className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
          </>}>
          <div className="field">
            <label>Role</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option>Employee</option>
              <option>Department Head</option>
              <option>Asset Manager</option>
              <option>Admin</option>
            </select>
            <div className="field-hint">Promoting to Department Head or Asset Manager unlocks approval workflows for this person.</div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Department</label>
              <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">— None —</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ActiveStatus })}>
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </div>
          </div>
          {form.status === 'Inactive' && (
            <div className="field-hint" style={{ color: 'var(--amber)' }}>
              Inactive accounts can't sign in. Assets they hold stay allocated until returned or transferred.
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

/* =============== Page =============== */
export default function OrganizationPage() {
  return (
    <RequireRole roles={['Admin']}>
      <OrgSetup />
    </RequireRole>
  );
}

function OrgSetup() {
  const { user } = useUser();
  const [tab, setTab] = useState('departments');
  const [departments, setDepartments] = useState<Department[] | null>(null);
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [employees, setEmployees] = useState<User[] | null>(null);
  const [error, setError] = useState('');

  const reload = (): void => {
    Promise.all([departmentService.list(), categoryService.list(), employeeService.list()])
      .then(([d, c, e]) => { setDepartments(d); setCategories(c); setEmployees(e); })
      .catch((e) => setError(errMsg(e)));
  };
  useEffect(reload, []);

  if (error) return <Empty icon="⚠" title="Couldn't load organization data" hint={error} />;
  if (!departments || !categories || !employees) return <Loading />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Organization Setup</h1>
          <div className="page-sub">Master data that every other module depends on.</div>
        </div>
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'departments'} className={`tab ${tab === 'departments' ? 'active' : ''}`} onClick={() => setTab('departments')}>Departments</button>
        <button role="tab" aria-selected={tab === 'categories'} className={`tab ${tab === 'categories' ? 'active' : ''}`} onClick={() => setTab('categories')}>Asset Categories</button>
        <button role="tab" aria-selected={tab === 'employees'} className={`tab ${tab === 'employees' ? 'active' : ''}`} onClick={() => setTab('employees')}>Employee Directory</button>
      </div>
      {tab === 'departments' && <DepartmentsTab departments={departments} employees={employees} reload={reload} />}
      {tab === 'categories' && <CategoriesTab categories={categories} reload={reload} />}
      {tab === 'employees' && <EmployeesTab employees={employees} departments={departments} reload={reload} currentUserId={user.id} />}
    </>
  );
}
