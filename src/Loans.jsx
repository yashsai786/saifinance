import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CollateralGallery } from './CollateralPhoto.jsx';
import { loanMatches, newestLoanFirst } from '../server/loanSearch.js';
import { requestApi } from './api.js';

const collateral = { gold: 'Gold', silver: 'Silver', vehicle: 'Vehicle', house: 'House', unsecured: 'Unsecured', other: 'Other' };
const plans = { monthlyInterest: 'Monthly interest', interestAtClosure: 'Interest at closure', fixedEmi: 'Fixed EMI' };
const field = 'mt-1 block w-full rounded border border-slate-300 px-3 py-2';
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = (paise) => currency.format(paise / 100);

export function Loans() {
  const { customerId } = useParams();
  const { state } = useLocation();
  const endpoint = '/customers/' + customerId + '/loans';
  const [records, setRecords] = useState(null);
  const [listError, setListError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [type, setType] = useState('gold');
  const [plan, setPlan] = useState('monthlyInterest');
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');
  const [tenure, setTenure] = useState('');
  const [filterAmount, setFilterAmount] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [loanDate, setLoanDate] = useState('');
  const [existing, setExisting] = useState(false);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const backdated = Boolean(loanDate && loanDate < today);

  useEffect(() => {
    const controller = new AbortController();
    requestApi(endpoint, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setRecords(data.loans); })
      .catch((failure) => { if (!controller.signal.aborted) setListError(failure.message); });
    return () => controller.abort();
  }, [endpoint]);

  const previous = records?.find((loan) => loan.collateralType === type);
  const principalPaise = Math.round(Number(amount) * 100);
  const monthlyRateBasisPoints = Math.round(Number(rate) * 100);
  const months = Number(tenure);
  const showEmi = plan === 'fixedEmi' && rate !== '' && principalPaise >= months && months > 0 && Number.isInteger(months);
  const monthlyInterest = Math.round(principalPaise * monthlyRateBasisPoints / 10000);
  const monthlyPrincipal = showEmi ? Math.floor(principalPaise / months) : 0;
  const lastEmi = principalPaise - monthlyPrincipal * (months - 1) + monthlyInterest;
  const metal = type === 'gold' || type === 'silver';
  const [returningId, setReturningId] = useState(null);
  const [returnError, setReturnError] = useState('');

  async function markReturned(loan) {
    setReturningId(loan.id);
    setReturnError('');
    try {
      await requestApi('/loans/' + loan.id + '/collateral', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returned: true }),
      });
      setRecords((current) => current.map((record) => record.id === loan.id
        ? { ...record, collateralReturnedAt: new Date().toISOString() } : record));
    } catch (failure) {
      setReturnError(failure.message);
    } finally {
      setReturningId(null);
    }
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const loan = await requestApi(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          principalPaise, monthlyRateBasisPoints, plan, months,
          loanDate: fields.get('loanDate'),
          collateralType: type,
          weightGrams: metal ? Number(fields.get('weightGrams')) : null,
          collateralDescription: fields.get('description') ?? '',
          ...(backdated && existing ? { openingBalance: {
            date: fields.get('openingDate'),
            principal: Math.round(Number(fields.get('pendingPrincipal')) * 100),
            interest: Math.round(Number(fields.get('pendingInterest')) * 100),
            paidEmis: Number(fields.get('paidEmis')),
          } } : {}),
        }),
      });
      setRecords((current) => [loan, ...(current ?? [])].sort(newestLoanFirst));
      setNotice('Loan created.');
      form.reset();
      setAmount('');
      setRate('');
      setTenure('');
      setLoanDate('');
      setExisting(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Link className="text-emerald-800 underline" to="/customers">Customers</Link>
      <Link className="ml-4 text-emerald-800 underline" to={"/customers/" + customerId + "/statement"}>Customer statement</Link>
      <h1 className="mt-3 text-3xl font-semibold">{state?.name ? state.name + ' · Loans' : 'Customer loans'}</h1>
      {listError && <p className="mt-4 text-red-700" role="alert">{listError}</p>}
      {!records && !listError && <p className="mt-4" role="status">Loading loans…</p>}
      {records && (
        <div className="mt-6 grid items-start gap-8 md:grid-cols-[1fr_1fr]">
          <form onSubmit={save} className="space-y-3 rounded border border-slate-200 p-4">
            <h2 className="font-semibold">New loan</h2>
            <label className="block">Amount (₹)
              <input className={field} type="number" required min="0.01" max="1000000000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
            </label>
            <label className="block">Loan date<input className={field} type="date" name="loanDate" min="1900-01-01" max={today} value={loanDate} onChange={(event) => setLoanDate(event.target.value)} required /></label>
            <label className="block">Collateral
              <select className={field} value={type} onChange={(event) => setType(event.target.value)}>
                {Object.entries(collateral).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {metal && <label className="block">Total weight (grams)<input className={field} type="number" name="weightGrams" min="0.001" step="0.001" required /></label>}
            {type !== 'unsecured' && <label className="block">Collateral description<input className={field} name="description" maxLength={500} /></label>}
            <label className="block">Monthly ROI (%)
              <input className={field} type="number" required min="0" max="100" step="0.01" value={rate} onChange={(event) => setRate(event.target.value)} aria-describedby="previous-rate" />
            </label>
            <p id="previous-rate" className="text-sm text-slate-600">
              Previous {collateral[type].toLowerCase()} ROI · {previous ? (previous.monthlyRateBasisPoints / 100) + '% per month · ' + previous.loanDate : 'None'}
            </p>
            <label className="block">Repayment plan
              <select className={field} value={plan} onChange={(event) => setPlan(event.target.value)}>
                {Object.entries(plans).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {plan === 'fixedEmi' && (
              <label className="block">Tenure (months)
                <input className={field} type="number" min="1" max="600" required value={tenure} onChange={(event) => setTenure(event.target.value)} />
              </label>
            )}
            {backdated && <label className="flex items-center gap-2">
              <input type="checkbox" checked={existing} onChange={(event) => setExisting(event.target.checked)} /> Existing loan with an opening balance
            </label>}
            {backdated && existing && <fieldset className="space-y-3 rounded border border-slate-200 p-3">
              <legend className="px-1 font-semibold">Opening balance</legend>
              <label className="block">Balance as of
                <input className={field} type="date" name="openingDate" min={loanDate} max={today} defaultValue={today} required />
              </label>
              {plan === 'fixedEmi' ? (
                <label className="block">EMIs already paid
                  <input className={field} type="number" name="paidEmis" min="0" max={Math.max(0, months - 1)} step="1" defaultValue="0" required />
                </label>
              ) : (
                <label className="block">Principal still unpaid (₹)
                  <input className={field} type="number" name="pendingPrincipal" min="0" max={principalPaise / 100} step="0.01" required />
                </label>
              )}
              <label className="block">Interest already accrued and still unpaid (₹)
                <input className={field} type="number" name="pendingInterest" min="0" step="0.01" defaultValue="0" required />
              </label>
              <p className="text-sm text-slate-600">Enter the balances from your records as of this date. Future dues follow the original loan date.</p>
            </fieldset>}
            {showEmi && <p role="status">
              {months > 1 && <>{money(monthlyPrincipal + monthlyInterest)} per month · </>}
              Final EMI {money(lastEmi)} · Monthly interest {money(monthlyInterest)}
            </p>}
            <button className="rounded bg-emerald-800 px-4 py-2 text-white disabled:opacity-50" disabled={saving}>{saving ? 'Saving…' : 'Create loan'}</button>
            {error && <p className="text-red-700" role="alert">{error}</p>}
            {notice && <p role="status">{notice}</p>}
          </form>
          <section>
            <h2 className="font-semibold">Loan history</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-sm">Exact loan amount (₹)
                <input className={field} type="number" min="0.01" step="0.01" value={filterAmount} onChange={(event) => setFilterAmount(event.target.value)} />
              </label>
              <label className="text-sm">Date taken
                <input className={field} type="date" value={filterDate} onChange={(event) => setFilterDate(event.target.value)} />
              </label>
            </div>
            {(filterAmount || filterDate) && <button type="button" className="mt-2 text-sm text-emerald-800 underline" onClick={() => {
              setFilterAmount('');
              setFilterDate('');
            }}>Clear filters</button>}
            {returnError && <p role="alert" className="text-red-700">{returnError}</p>}
            {['active', 'closed'].map((status) => {
              const group = records.filter((loan) => loan.status === status && loanMatches(loan, filterAmount, filterDate)).sort(newestLoanFirst);
              return <div key={status} className="mt-5 rounded-xl border border-slate-200 px-4 py-3">
                <h3 className="font-semibold">{status === 'active' ? 'Active loans' : 'Closed loans'} <span className="text-sm font-normal text-slate-500">({group.length})</span></h3>
                {group.length === 0 && <p className="mt-2 text-sm text-slate-600">No {status} loans.</p>}
                <ul className="mt-3 divide-y divide-slate-200">
                  {group.map((loan) => <li key={loan.id} className="py-3">
                    <p className="font-medium">{money(loan.principalPaise)} · {collateral[loan.collateralType]}</p>
                    <p className="text-sm text-slate-600">{loan.loanDate} · {plans[loan.plan]} · {loan.monthlyRateBasisPoints / 100}% monthly · {loan.status === "closed" ? "Closed" : "Active"}</p>
                    {loan.openingBalance && <p className="text-sm text-slate-600">
                      Opening balance {loan.openingBalance.date} · {money(loan.openingBalance.principal)} principal · {money(loan.openingBalance.interest)} interest
                      {loan.plan === 'fixedEmi' && ' · ' + loan.openingBalance.paidEmis + ' EMIs already paid'}
                    </p>}
                    <Link className="text-emerald-800 underline" to={loan.id + "/payments"}>Payments</Link>
                    {loan.status === "closed" && loan.collateralType !== "unsecured" && (loan.collateralReturnedAt ? (
                      <p className="text-sm">Collateral returned</p>
                    ) : (
                      <button className="ml-3 text-emerald-800 underline" type="button" disabled={returningId !== null} onClick={() => markReturned(loan)}>Mark collateral returned</button>
                    ))}
                    {(loan.collateralType === "gold" || loan.collateralType === "silver") && <CollateralGallery loanId={loan.id} />}
                  </li>)}
                </ul>
              </div>;
            })}
          </section>
        </div>
      )}
    </>
  );
}
