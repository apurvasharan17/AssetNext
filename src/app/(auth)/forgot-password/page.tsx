'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { authService } from '@/lib/api/services';
import BrandSide from '@/components/BrandSide';
import { useToast } from '@/components/ui';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await authService.forgotPassword(email);
    setSent(true);
    toast('Reset link sent — check your inbox.');
  };

  return (
    <div className="auth-wrap">
      <BrandSide />
      <div className="auth-form-side">
        <div className="auth-card">
          <h1>Reset password</h1>
          <div className="page-sub">Enter your work email and we&apos;ll send a reset link.</div>
          {sent ? (
            <div className="demo-box">If an account exists for <b>{email}</b>, a reset link is on its way.</div>
          ) : (
            <form onSubmit={submit}>
              <div className="field">
                <label htmlFor="fp-email">Email</label>
                <input id="fp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
              </div>
              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>Send reset link</button>
            </form>
          )}
          <div style={{ marginTop: 12, fontSize: 13 }}>
            <Link href="/login">← Back to sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
