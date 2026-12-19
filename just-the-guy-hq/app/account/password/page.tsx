'use client';

import { createClient } from '@supabase/supabase-js';
import { useEffect, useState, type FormEvent } from 'react';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const auth = url && key ? createClient(url, key).auth : null;

export default function AccountPassword() {
  const [status, setStatus] = useState<'checking' | 'signed-out' | 'ready' | 'saved'>('checking');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const result = await auth?.getUser();
        if (active) setStatus(result?.data.user && !result.error ? 'ready' : 'signed-out');
      } catch {
        if (active) setStatus('signed-out');
      }
    }
    void check();
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || status !== 'ready' || busy) return;
    if (password.length < 12 || password !== confirmation) {
      setError('Use at least 12 characters and make sure both passwords match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const verified = await auth.getUser();
      if (!verified.data.user || verified.error) {
        setStatus('signed-out');
        return;
      }
      const result = await auth.updateUser({ password });
      if (result.error) {
        setError(result.error.code === 'reauthentication_needed'
          ? 'HQ needs a fresh sign-in before you can change this password. Use a new setup link, then reopen this page.'
          : result.error.message);
        return;
      }
      setStatus('saved');
    } catch {
      setError('HQ couldn’t save the password. Please try again.');
    } finally {
      setPassword('');
      setConfirmation('');
      setBusy(false);
    }
  }

  return <main className="authPage hqBrandedAuth"><section className="authCard">
    <img className="hqAuthLogo" src="/jtg-email-logo.png" alt="Just The Guy Gutters & Exteriors" />
    <span className="eyebrow hqAuthSlogan">I Know Just The Guy.</span>
    <h1>{status === 'saved' ? 'HQ password saved' : 'Set your HQ password'}</h1>
    {status === 'checking' && <p role="status">Checking your HQ sign-in…</p>}
    {status === 'signed-out' && <p role="status">Open this page in the same browser where you’re already signed in to HQ. If you’re signed out, use the setup link from the HQ sign-in page first.</p>}
    {status === 'saved' && <p role="status">Use this new password the next time you sign in to HQ. Your Gmail password has not changed.</p>}
    {error && <div className="error" role="alert">{error}</div>}
    {status === 'ready' && <>
      <p>You’re signed in. Choose a password for HQ only. It will replace the existing password for this account.</p>
      <form className="formStack" onSubmit={save}>
        <label>New HQ password<input type="password" autoComplete="new-password" required minLength={12} value={password} onChange={event => setPassword(event.target.value)} disabled={busy} /></label>
        <label>Confirm new HQ password<input type="password" autoComplete="new-password" required minLength={12} value={confirmation} onChange={event => setConfirmation(event.target.value)} disabled={busy} /></label>
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save HQ password'}</button>
      </form>
    </>}
    <p><a className="textButton" href="/">Back to HQ</a></p>
  </section></main>;
}
