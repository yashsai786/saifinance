import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { requestApi } from './api.js';

const format = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = (paise) => format.format(paise / 100);

export function PaymentReceipt() {
  const { loanId, paymentId } = useParams();
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setReceipt(null);
    setError('');
    requestApi('/loans/' + loanId + '/payments/' + paymentId, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setReceipt(data); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [loanId, paymentId]);

  return <>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!receipt && !error && <p role="status">Loading receipt…</p>}
    {receipt && <>
      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <Link className="text-emerald-800 underline" to={'/customers/' + receipt.customerId + '/loans/' + loanId + '/payments'}>Payment history</Link>
        {!receipt.reversal && <button type="button" className="rounded bg-emerald-800 px-4 py-2 text-white" onClick={() => window.print()}>Print receipt</button>}
      </div>
      <article className="mx-auto max-w-2xl rounded border border-slate-200 p-6 print:border-0">
        <p className="font-semibold text-emerald-900">Sai Finance</p>
        <h1 className="mt-1 text-2xl font-semibold">{receipt.closeLoan ? 'Settlement receipt' : 'Payment receipt'}</h1>
        {receipt.reversal && <p className="mt-3 font-semibold text-red-700">Reversed · {receipt.reversal.reason}</p>}
        <dl className="mt-5 grid grid-cols-2 gap-3 break-words text-sm">
          <dt>Customer</dt><dd>{receipt.customerName}</dd>
          <dt>Payment date</dt><dd>{receipt.date}</dd>
          <dt>Receipt reference</dt><dd>{receipt.id}</dd>
          <dt>Loan reference</dt><dd>{loanId}</dd>
          <dt>Principal received</dt><dd>{money(receipt.principalPaise)}</dd>
          <dt>Interest received</dt><dd>{money(receipt.interestPaise)}</dd>
          {receipt.closeLoan && <>
            <dt>Principal written off</dt><dd>{money(receipt.badDebtPaise)}</dd>
            <dt>Interest waived</dt><dd>{money(receipt.waivedInterestPaise)}</dd>
          </>}
          <dt className="border-t pt-2 font-semibold">Total received</dt>
          <dd className="border-t pt-2 font-semibold">{money(receipt.receivedPaise)}</dd>
        </dl>
      </article>
    </>}
  </>;
}
