import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { requestApi } from './api.js';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = (paise) => currency.format(paise / 100);
const paise = (value) => Math.round(Number(value) * 100);
const field = 'mt-1 block w-full rounded border border-slate-300 px-3 py-2';

export function Payments() {
  const { customerId, loanId } = useParams();
  const endpoint = '/loans/' + loanId + '/payments';
  const [date, setDate] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()));
  const [data, setData] = useState(null);
  const [principal, setPrincipal] = useState('');
  const [interest, setInterest] = useState('');
  const [closeLoan, setCloseLoan] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [error, setError] = useState('');
  const [reversing, setReversing] = useState(null);
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState('');
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setLookupError('');
    if (date) {
      requestApi(endpoint + '?' + new URLSearchParams({ date }), { signal: controller.signal })
        .then((result) => { if (!controller.signal.aborted) setData(result); })
        .catch((failure) => { if (!controller.signal.aborted) setLookupError(failure.message); });
    }
    return () => controller.abort();
  }, [date, endpoint, revision]);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await requestApi(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, principalPaise: paise(principal), interestPaise: paise(interest), closeLoan, requestId, expectedBalance: data.balance }),
      });
      setNotice(closeLoan ? 'Loan closed.' : 'Payment saved.');
      setPrincipal('');
      setInterest('');
      setCloseLoan(false);
      setRequestId(crypto.randomUUID());
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409) {
        setCloseLoan(false);
        setRequestId(crypto.randomUUID());
        setRevision((value) => value + 1);
      }
    } finally {
      setBusy(false);
    }
  }

  async function reversePayment(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await requestApi(endpoint + '/' + reversing + '/reversal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      setReversing(null);
      setReason('');
      setCloseLoan(false);
      setPrincipal('');
      setInterest('');
      setRequestId(crypto.randomUUID());
      setNotice('Payment reversed. Enter a new payment if needed.');
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const principalLeft = (data?.balance.principal ?? 0) - paise(principal);
  const interestLeft = (data?.balance.interest ?? 0) - paise(interest);

  return (
    <>
      <Link className="text-emerald-800 underline" to={'/customers/' + customerId + '/loans'}>Customer loans</Link>
      <h1 className="mt-3 text-3xl font-semibold">Loan payments</h1>
      <label className="mt-4 block max-w-xs">Payment date
        <input className={field} disabled={busy} type="date" value={date} onChange={(event) => {
          setData(null);
          setDate(event.target.value);
          setRequestId(crypto.randomUUID());
        }} />
      </label>
      {lookupError && <p role="alert" className="mt-3 text-red-700">{lookupError}</p>}
      {!data && !lookupError && date && <p className="mt-3" role="status">Loading loan balance…</p>}
      {error && <p className="mt-3" role="alert">{error}</p>}
      {notice && <p className="mt-3" role="status">{notice}</p>}
      {data?.status === 'active' && (
        <form onSubmit={save} className="mt-4 max-w-md space-y-3 rounded border border-slate-200 p-4">
          <p>Principal {money(data.balance.principal)} · Interest {money(data.balance.interest)}</p>
          <label className="block">Principal paid (₹)
            <input className={field} disabled={busy} type="number" min="0" max={data.balance.principal / 100} step="0.01" value={principal}
              onChange={(event) => { setPrincipal(event.target.value); setRequestId(crypto.randomUUID()); }} />
          </label>
          <label className="block">Interest paid (₹)
            <input className={field} disabled={busy} type="number" min="0" max={data.balance.interest / 100} step="0.01" value={interest}
              onChange={(event) => { setInterest(event.target.value); setRequestId(crypto.randomUUID()); }} />
          </label>
          <label className="flex items-center gap-2">
            <input disabled={busy} type="checkbox" checked={closeLoan} onChange={(event) => {
              setCloseLoan(event.target.checked);
              setRequestId(crypto.randomUUID());
            }} /> Close loan (foreclosure)
          </label>
          {principalLeft >= 0 && interestLeft >= 0 && <p>
            Received {money(paise(principal) + paise(interest))} · {closeLoan
              ? 'Bad debt ' + money(principalLeft) + ' · Interest waived ' + money(interestLeft)
              : 'Principal left ' + money(principalLeft) + ' · Interest left ' + money(interestLeft)}
          </p>}
          <button className="rounded bg-emerald-800 px-4 py-2 text-white disabled:opacity-50"
            disabled={busy || principalLeft < 0 || interestLeft < 0 || (!closeLoan && paise(principal) + paise(interest) === 0)}>
            {closeLoan ? 'Confirm closure' : 'Save payment'}
          </button>
        </form>
      )}
      {data?.status === 'closed' && <p className="mt-4">Loan closed</p>}
      {data?.installments?.length > 0 && <section className="mt-6">
        <h2 className="font-semibold">EMI schedule</h2>
        <ol className="mt-2 divide-y divide-slate-200">
          {data.installments.map((entry) => <li key={entry.number} className="py-2">
            {entry.dueDate} · {money(entry.principal + entry.interest)} · {entry.status}
            {entry.status === "pending" && " · " + money(entry.remaining) + " remaining"}
          </li>)}
        </ol>
      </section>}
      {data && <section className="mt-6">
        <h2 className="font-semibold">Payment history</h2>
        {!data.payments.length && <p className="mt-2 text-slate-600">No payments yet.</p>}
        <ul className="mt-2 divide-y divide-slate-200">
          {data.payments.map((payment) => <li key={payment.id} className="py-3">
            <p>{payment.date} · Received {money(payment.receivedPaise)}{payment.closeLoan && ' · Closed'}</p>
            <p className="text-sm text-slate-600">Principal {money(payment.principalPaise)} · Interest {money(payment.interestPaise)}</p>
            <Link className="text-sm text-emerald-800 underline" to={"/loans/" + loanId + "/receipts/" + payment.id}>View receipt</Link>
            {payment.reversal && <p className="mt-1 text-sm text-red-700">
              Reversed {new Date(payment.reversal.at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })} · {payment.reversal.reason}
            </p>}
            {data.canReverse && !payment.reversal && reversing !== payment.id && (
              <button type="button" disabled={busy} className="ml-3 text-sm text-red-700 underline" onClick={() => {
                setReversing(payment.id);
                setReason('');
                setError('');
              }}>Reverse payment</button>
            )}
            {reversing === payment.id && !payment.reversal && <form className="mt-3 space-y-3" onSubmit={reversePayment}>
              <label className="block">Reason for reversal
                <textarea className={field + ' p-2'} required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
              </label>
              <button type="submit" disabled={busy || !reason.trim()} className="rounded bg-red-700 px-3 py-2 text-white disabled:opacity-50">Confirm reversal</button>
              <button type="button" disabled={busy} className="ml-3 underline" onClick={() => setReversing(null)}>Cancel</button>
            </form>}
            {payment.closeLoan && <p className="text-sm text-slate-600">Bad debt {money(payment.badDebtPaise)} · Interest waived {money(payment.waivedInterestPaise)}</p>}
          </li>)}
        </ul>
      </section>}
    </>
  );
}
