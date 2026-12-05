import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoanSearch } from './LoanSearch.jsx';
import { requestApi } from './api.js';

const fieldStyle = 'mt-1 block w-full rounded border border-slate-300 px-3 py-2';
const buttonStyle = 'rounded border border-emerald-700 px-3 py-2 font-medium text-emerald-900 disabled:opacity-50';

const requestCustomers = (path, options) => requestApi('/customers' + path, options);

export function Customers() {
  const [search, setSearch] = useState('');
  const [cursors, setCursors] = useState([null]);
  const [page, setPage] = useState(null);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [listError, setListError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const cursor = cursors.at(-1);

  useEffect(() => {
    const controller = new AbortController();
    setPage(null);
    setListError('');
    const params = new URLSearchParams({ search });
    if (cursor) params.set('after', cursor);
    requestCustomers('?' + params, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setPage(data); })
      .catch((error) => { if (!controller.signal.aborted) setListError(error.message); });
    return () => controller.abort();
  }, [search, cursor, revision]);

  function edit(customer) {
    setEditing(customer?.id ?? null);
    setName(customer?.name ?? '');
    setPhone(customer?.phone ?? '');
    setSaveError('');
    setNotice('');
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setSaveError('');
    setNotice('');
    try {
      await requestCustomers(editing ? '/' + editing : '', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone }),
      });
      edit(null);
      setNotice(editing ? 'Customer updated.' : 'Customer added.');
      setSearch('');
      setCursors([null]);
      setRevision((value) => value + 1);
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <h1 className="text-3xl font-semibold text-emerald-950">Customers</h1>
      <div className="mt-6 grid items-start gap-8 md:grid-cols-[1fr_2fr]">
        <form onSubmit={save} className="space-y-3 rounded-lg border border-slate-200 p-4">
          <h2 className="font-semibold">{editing ? 'Edit customer' : 'Add customer'}</h2>
          <label className="block">Name
            <input className={fieldStyle} value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} />
          </label>
          <label className="block">Phone
            <input className={fieldStyle} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required maxLength={21} />
          </label>
          <div className="flex gap-2">
            <button className={buttonStyle} disabled={saving}>{saving ? 'Saving…' : 'Save customer'}</button>
            {editing && <button type="button" disabled={saving} onClick={() => edit(null)}>Cancel</button>}
          </div>
          {saveError && <p role="alert" className="text-red-700">{saveError}</p>}
          {notice && <p role="status">{notice}</p>}
        </form>
        <section aria-label="Customer list">
          <label className="block">Search by name
            <input className={fieldStyle} type="search" maxLength={100} value={search} onChange={(event) => {
              setSearch(event.target.value);
              setCursors([null]);
            }} />
          </label>
          {listError && <p className="mt-3 text-red-700" role="alert">{listError}</p>}
          {!page && !listError && <p className="mt-3" role="status">Loading customers…</p>}
          {page && (
            <>
              {page.customers.length === 0 && <p className="mt-3">No customers found.</p>}
              <ul className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
                {page.customers.map((customer) => (
                  <li key={customer.id} className="flex items-center justify-between gap-4 py-3">
                    <div>
                      <p className="font-medium">{customer.name}</p>
                      <p className="text-sm text-slate-600">{customer.phone}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link className={buttonStyle} to={customer.id + "/loans"} state={{ name: customer.name }}>Loans</Link>
                      <button type="button" className={buttonStyle} disabled={saving} onClick={() => edit(customer)} aria-label={'Edit ' + customer.name}>Edit</button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="mt-3 flex gap-2">
            {cursors.length > 1 && <button type="button" className={buttonStyle} onClick={() => setCursors(cursors.slice(0, -1))}>Previous</button>}
            {page?.nextCursor && <button type="button" className={buttonStyle} onClick={() => setCursors([...cursors, page.nextCursor])}>Next</button>}
          </div>
        </section>
      </div>
      <LoanSearch />
    </>
  );
}
