import React, { useEffect, useState } from 'react';
import {
  GoogleAuthProvider, onIdTokenChanged, signInWithEmailAndPassword, signInWithPopup, signOut,
} from 'firebase/auth';
import { auth } from './firebase.js';

const buttonStyle = 'rounded-md border border-slate-300 px-4 py-2 font-medium disabled:opacity-50';

export function AuthGate({ children }) {
  const [session, setSession] = useState('checking');
  const [accessRole, setAccessRole] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let controller;
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;

      if (!user) {
        setSession('signed-out');
        return;
      }

      setSession('checking');
      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/session', {
          headers: { Authorization: 'Bearer ' + token },
          signal,
        });
        if (signal.aborted) return;
        if (response.status === 403) {
          setSession('denied');
        } else if (response.ok) {
          const { role } = await response.json();
          if (!signal.aborted) {
            setAccessRole(role);
            setSession(role === 'admin' || role === 'staff' ? 'allowed' : 'denied');
          }
        } else {
          setSession('error');
        }
      } catch {
        if (!signal.aborted) setSession('error');
      }
    });

    return () => {
      unsubscribe();
      controller?.abort();
    };
  }, []);

  async function runAuth(action) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch {
      setError('Could not complete the request. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function submitEmail(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    runAuth(() => signInWithEmailAndPassword(auth, fields.get('email').trim(), fields.get('password')));
  }

  if (session === 'allowed') {
    return children(() => runAuth(() => signOut(auth)), busy, error, accessRole);
  }

  return (
    <main className="auth-layout">
      <aside className="auth-side">
        <div className="brand"><span className="brand-mark" aria-hidden="true">₹</span>Sai Finance</div>
        <div>
          <h2>Manage your loan portfolio</h2>
          <p className="mt-5">Track customers, repayments and collateral in one place.</p>
        </div>
      </aside>
      <section className="auth-card" aria-labelledby="auth-title">
      <h1 id="auth-title">
        {session === 'denied' ? 'Not authorized' : session === 'signed-out' ? 'Sign in' : 'Sai Finance'}
      </h1>
      {session === 'checking' && <p className="mt-4" role="status">Checking access…</p>}
      {session === 'signed-out' && (
        <div className="mt-6 space-y-4">
          <button className={buttonStyle + " auth-secondary"} disabled={busy} onClick={() => runAuth(() => signInWithPopup(auth, new GoogleAuthProvider()))}>
            Sign in with Google
          </button>
          <div className="auth-divider">or use your email</div>
          <form className="space-y-4" onSubmit={submitEmail}>
            <label className="block">
              Email
              <input className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" name="email" type="email" autoComplete="username" required />
            </label>
            <label className="block">
              Password
              <input className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" name="password" type="password" autoComplete="current-password" required />
            </label>
            <button className={buttonStyle + " auth-primary"} disabled={busy} type="submit">Sign in</button>
          </form>
        </div>
      )}
      {session === 'denied' && <p className="mt-4">Your account has no access to Sai Finance. Ask the administrator to approve it.</p>}
      {session === 'error' && <p className="mt-4" role="alert">Could not verify access. Sign out and try again.</p>}
      {(session === 'denied' || session === 'error') && (
        <button className={buttonStyle + ' mt-6'} disabled={busy} onClick={() => runAuth(() => signOut(auth))}>Sign out</button>
      )}
      {error && <p className="mt-4 text-red-700" role="alert">{error}</p>}
      </section>
    </main>
  );
}
