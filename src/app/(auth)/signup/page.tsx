'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import BrandSide from '@/components/BrandSide';
import { errMsg } from '@/components/ui';

type Form = { name: string; email: string; password: string };

export default function SignupPage() {
  const { signup } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState<Form>({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signup(form);
      router.push('/');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <BrandSide />
      <div className="auth-form-side">
        <div className="auth-card">
          <h1>Create your account</h1>
          <div className="page-sub">
            New accounts join as <b>Employee</b>. Department Head and Asset Manager
            roles are granted by your Admin from the Employee Directory.
          </div>
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="su-name">Full name</label>
              <input id="su-name" value={form.name} onChange={set('name')} required autoFocus />
            </div>
            <div className="field">
              <label htmlFor="su-email">Work email</label>
              <input id="su-email" type="email" value={form.email} onChange={set('email')} required />
            </div>
            <div className="field">
              <label htmlFor="su-pass">Password</label>
              <input id="su-pass" type="password" value={form.password} onChange={set('password')} required minLength={6} />
              <div className="field-hint">At least 6 characters.</div>
            </div>
            {error && <div className="field-hint" style={{ color: 'var(--danger)', marginBottom: 10 }}>{error}</div>}
            <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>
              {busy ? 'Creating…' : 'Create account'}
            </button>
          </form>
          <div style={{ marginTop: 12, fontSize: 13 }}>
            Already registered? <Link href="/login">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
