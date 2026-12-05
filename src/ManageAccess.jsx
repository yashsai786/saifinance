import React, { useEffect, useState } from 'react';
import { requestApi } from './api.js';

export function ManageAccess() {
  const [users, setUsers] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    requestApi('/admin/users', { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setUsers(data.users); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);

  async function setRole(user, role) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await requestApi('/admin/users/' + encodeURIComponent(user.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      setUsers((current) => current.map((entry) => entry.id === user.id ? { ...entry, role } : entry));
      setNotice(role ? 'Staff access granted.' : 'Staff access revoked.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <h1 className="text-3xl font-semibold">Manage access</h1>
    {error && <p className="mt-4 text-red-700" role="alert">{error}</p>}
    {notice && <p className="mt-4" role="status">{notice}</p>}
    {!users && !error && <p role="status" className="mt-4">Loading users…</p>}
    {users && <ul className="mt-4 divide-y divide-slate-200">
      {users.map((user) => <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div>
          <p className="font-medium">{user.email ?? user.id}</p>
          <p className="text-sm text-slate-600">{user.role ?? 'No access'}</p>
        </div>
        {user.role !== 'admin' && <button className="rounded border px-3 py-2 disabled:opacity-50" type="button" disabled={busy}
          onClick={() => setRole(user, user.role === 'staff' ? null : 'staff')}>
          {user.role === 'staff' ? 'Revoke staff access' : 'Grant staff access'}
        </button>}
      </li>)}
    </ul>}
  </>;
}
