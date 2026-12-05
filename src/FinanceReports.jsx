import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { requestApi } from './api.js';
import { statementCsv } from './statementCsv.js';

const format = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = (paise) => format.format(paise / 100);

function useReport(path) {
  const [result, setResult] = useState({ path: '', data: null, error: '' });
  useEffect(() => {
    const controller = new AbortController();
    requestApi(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ path, data, error: '' }); })
      .catch((failure) => { if (!controller.signal.aborted) setResult({ path, data: null, error: failure.message }); });
    return () => controller.abort();
  }, [path]);
  return result.path === path ? result : { data: null, error: '' };
}

function Totals({ entries }) {
  return <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {entries.map(([label, value, tone]) => <div key={label} className="metric-card" data-tone={tone}>
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="mt-1 text-xl font-semibold text-emerald-950">{value}</dd>
    </div>)}
  </dl>;
}

export function Portfolio() {
  const { data, error } = useReport('/reports/portfolio');
  return <>
    <div className="portfolio-hero">
      <h1>Loan portfolio</h1>
      {data && <>
        <p className="portfolio-date">As of {new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(data.date))}</p>
        <dl className="portfolio-balance"><dt>Principal outstanding</dt><dd>{money(data.principalOutstanding)}</dd></dl>
      </>}
      <div className="portfolio-actions"><Link to="/customers">View customers</Link><Link to="/dues">Check dues</Link></div>
    </div>
    {error && <p className="mt-4 text-red-700" role="alert">{error}</p>}
    {!data && !error && <p role="status" className="mt-4">Loading portfolio…</p>}
    {data && <>
      <Totals entries={[
        ['Customers', data.customers], ['Active loans', data.activeLoans], ['Closed loans', data.closedLoans],
        ['Principal disbursed', money(data.disbursed)],
        ['Interest outstanding', money(data.interestOutstanding)], ['Total collected', money(data.payments.received), 'mint'],
        ['Principal written off', money(data.payments.badDebt), 'sand'], ['Interest waived', money(data.payments.waivedInterest)],
      ]} />
    </>}
  </>;
}

function downloadStatement(data, customerId) {
  const file = new Blob(['\uFEFF', statementCsv(data)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sai-finance-statement-' + customerId + '-' + data.date + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CustomerStatement() {
  const { customerId } = useParams();
  const { data, error } = useReport('/reports/customers/' + customerId + '/statement');
  return <>
    <Link className="text-emerald-800 underline" to={'/customers/' + customerId + '/loans'}>Customer loans</Link>
    <h1 className="mt-3 text-3xl font-semibold">{data ? data.name + ' · Statement' : 'Customer statement'}</h1>
    {error && <p className="mt-4 text-red-700" role="alert">{error}</p>}
    {!data && !error && <p role="status" className="mt-4">Loading statement…</p>}
    {data && <>
      <p className="mt-2 text-sm text-slate-600">As of {data.date}</p>
      <button type="button" className="mt-3 rounded border border-emerald-800 px-3 py-2 text-emerald-800" onClick={() => downloadStatement(data, customerId)}>Download CSV</button>
      <Totals entries={[
        ['Total collected', money(data.totals.received)], ['Principal collected', money(data.totals.principal)],
        ['Interest collected', money(data.totals.interest)], ['Principal written off', money(data.totals.badDebt)],
        ['Interest waived', money(data.totals.waivedInterest)],
      ]} />
      {!data.loans.length && <p className="mt-4">No loans recorded.</p>}
      {data.loans.map((loan) => <section className="mt-6 rounded border border-slate-200 p-4" key={loan.id}>
        <h2 className="font-semibold">{loan.loanDate} · {loan.collateralType} · {money(loan.principalPaise)}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {loan.status === 'closed' ? 'Closed' : 'Active'} · Principal left {money(loan.balance.principal)} · Interest left {money(loan.balance.interest)}
        </p>
        <Link className="text-sm text-emerald-800 underline" to={'/customers/' + customerId + '/loans/' + loan.id + '/payments'}>Open payments</Link>
        {loan.payments.length > 0 && <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr><th scope="col">Date</th><th scope="col">Principal</th><th scope="col">Interest</th><th scope="col">Received</th><th scope="col">Written off</th><th scope="col">Waived</th></tr></thead>
            <tbody>{loan.payments.map((payment) => <tr key={payment.id} className="border-t border-slate-200">
              <td className="py-2">{payment.date}{payment.reversal && <span className="block text-red-700">Reversed · {payment.reversal.reason}</span>}</td><td>{money(payment.principalPaise)}</td><td>{money(payment.interestPaise)}</td>
              <td>{money(payment.receivedPaise)}</td><td>{money(payment.badDebtPaise)}</td><td>{money(payment.waivedInterestPaise)}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>)}
    </>}
  </>;
}
