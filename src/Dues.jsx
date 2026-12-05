import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { requestApi } from './api.js';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export function Dues() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    requestApi('/reports/dues', { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setReport(data); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);

  return <>
    <h1 className="text-3xl font-semibold">Due and overdue</h1>
    {error && <p className="mt-4 text-red-700" role="alert">{error}</p>}
    {!error && !report && <p className="mt-4" role="status">Loading dues…</p>}
    {report?.dues.length === 0 && <p className="mt-4">No payments due.</p>}
    {report && <ul className="mt-4 divide-y divide-slate-200">
      {report.dues.map((due) => <li className="py-3" key={due.id}>
        <Link className="text-emerald-800 underline" to={'/customers/' + due.customerId + '/loans/' + due.id + '/payments'}>{due.name}</Link>
        <p>{currency.format(due.duePaise / 100)} · {due.dueDate === report.today ? 'Due today' : 'Overdue'}</p>
      </li>)}
    </ul>}
  </>;
}
