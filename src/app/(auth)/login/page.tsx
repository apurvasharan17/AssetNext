'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import BrandSide from '@/components/BrandSide';
import { errMsg } from '@/components/ui';

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@assetflow.io' },
  { role: 'Asset Manager', email: 'manager@assetflow.io' },
  { role: 'Dept. Head', email: 'head@assetflow.io' },
  { role: 'Employee', email: 'raj@assetflow.io' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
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
          <h1>Sign in</h1>
          <div className="page-sub">Welcome back. Enter your work credentials.</div>
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="li-email">Email</label>
              <input id="li-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </div>
            <div className="field">
              <label htmlFor="li-pass">Password</label>
              <input id="li-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error && <div className="field-hint" style={{ color: 'var(--danger)', marginBottom: 10 }}>{error}</div>}
            <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: 13 }}>
            <Link href="/forgot-password">Forgot password?</Link>
            <Link href="/signup">Create account</Link>
          </div>
          <div className="demo-box">
            <b>Demo accounts (password: demo123)</b>
            {DEMO_ACCOUNTS.map((d) => (
              <div className="demo-row" key={d.email}>
                <span>{d.role} — <code>{d.email}</code></span>
                <button type="button" className="btn btn-ghost btn-sm"
                  onClick={() => { setEmail(d.email); setPassword('demo123'); }}>
                  Fill
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
