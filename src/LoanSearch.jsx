import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { requestApi } from './api.js';
import { loanAmountInPaise } from '../server/loanSearch.js';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const field = 'mt-1 block w-full rounded border border-slate-300 px-3 py-2';

export function LoanSearch() {
  const [criteria, setCriteria] = useState(null);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!criteria) return;
    const controller = new AbortController();
    requestApi('/customers/loan-search?' + new URLSearchParams(criteria), { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResults(data.loans); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [criteria]);

  function search(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = fields.get('customerName').trim();
    const amount = fields.get('amount');
    const paise = loanAmountInPaise(amount);
    setResults(null);
    setError('');
    if ((!name && !amount) || (amount && paise === null)) {
      setCriteria(null);
      setError('Enter a customer name or an exact loan amount.');
      return;
    }
    setCriteria({ name, ...(paise === null ? {} : { amountPaise: String(paise) }) });
  }

  return <section className="mt-6">
    <h2 className="font-semibold">Search all loans</h2>
    <form className="mt-3 grid items-end gap-3 md:grid-cols-[1fr_1fr_auto]" onSubmit={search}>
      <label>Customer name<input className={field} name="customerName" type="search" maxLength={100} /></label>
      <label>Exact loan amount (₹)<input className={field} name="amount" type="number" min="0.01" max="1000000000" step="0.01" /></label>
      <button className="rounded bg-emerald-800 px-4 py-2 text-white" type="submit">Search loans</button>
    </form>
    {error && <p className="mt-3" role="alert">{error}</p>}
    {criteria && !results && !error && <p className="mt-3" role="status">Searching loans…</p>}
    {results && <div className="mt-4 space-y-3">
      <p role="status" className="text-sm text-slate-600">{results.length} matching {results.length === 1 ? 'loan' : 'loans'}</p>
      {['active', 'closed'].map((status) => {
        const group = results.filter((loan) => loan.status === status);
        if (!group.length) return null;
        return <div key={status}>
          <h3 className="font-semibold">{status === 'active' ? 'Active loans' : 'Closed loans'}</h3>
          <ul className="divide-y divide-slate-200">
        {group.map((loan) => <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={loan.id}>
          <div>
            <p className="font-medium">{loan.customerName} · {money.format(loan.principalPaise / 100)}</p>
            <p className="text-sm text-slate-600">{loan.loanDate} · {loan.status === 'closed' ? 'Closed' : 'Active'} · {loan.collateralType}</p>
          </div>
          <Link className="text-emerald-800 underline" to={'/customers/' + loan.customerId + '/loans/' + loan.id + '/payments'}>Open loan</Link>
        </li>)}
          </ul>
        </div>;
      })}
    </div>}
  </section>;
}
