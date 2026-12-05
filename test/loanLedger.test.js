import assert from 'node:assert/strict';
import test from 'node:test';
import { replayPayments } from '../server/loanLedger.js';
import { openingLoanState } from '../server/openingBalance.js';
import { balanceOn } from '../server/paymentMath.js';
import { installmentSchedule } from '../server/installments.js';

const loan = { loanDate: '2026-01-07', principalPaise: 10_000_000, monthlyRateBasisPoints: 150, plan: 'monthlyInterest' };
const payment = { id: 'first', date: '2026-02-07', createdAt: '2026-02-07T10:00:00Z', principalPaise: 2_000_000, interestPaise: 150_000, closeLoan: false };
const close = { id: 'close', date: '2026-02-08', createdAt: '2026-02-08T10:00:00Z', principalPaise: 7_500_000, interestPaise: 0, closeLoan: true,
  badDebtPaise: 500_000, waivedInterestPaise: 120_000 };

test('reversal recalculates principal and the next month interest', () => {
  const before = replayPayments(loan, [payment]).state;
  const after = replayPayments(loan, [{ ...payment, reversal: { reason: 'Wrong entry' } }]).state;
  assert.equal(balanceOn({ ...loan, ...before }, '2026-02-08').interest, 120_000);
  assert.equal(after.outstandingPrincipalPaise, 10_000_000);
  assert.equal(balanceOn({ ...loan, ...after }, '2026-02-08').interest, 300_000);
});

test('foreclosure reversal reopens the account without changing the preceding payment', () => {
  assert.equal(replayPayments(loan, [payment, close]).state.status, 'closed');
  const after = replayPayments(loan, [payment, { ...close, reversal: { reason: 'Closed by mistake' } }]).state;
  assert.equal(after.status, 'active');
  assert.equal(after.closedAt, null);
  assert.equal(after.outstandingPrincipalPaise, 8_000_000);
});

test('reversing an earlier payment cannot silently rewrite a later settlement', () => {
  assert.equal(replayPayments(loan, [close]).conflict.id, 'close');
});

test('opening balance carries forward first paid EMIs and unpaid interest', () => {
  const fixed = { ...loan, plan: 'fixedEmi', months: 10, status: 'active' };
  const opening = openingLoanState(fixed, { date: '2026-03-07', paidEmis: 1, interest: 150_000 });
  assert.equal(opening.outstandingPrincipalPaise, 9_000_000);
  assert.equal(opening.interestCycles, 2);
  const rows = installmentSchedule({ ...fixed, ...opening }, []);
  assert.equal(rows[0].status, 'paid');
  assert.equal(rows[1].remaining, 1_150_000);
  assert.equal(openingLoanState(fixed, { date: '2026-03-07', paidEmis: 3, interest: 0 }), null);
});

test('replay restores imported balances instead of recreating historical dues', () => {
  const opening = openingLoanState(loan, { date: '2026-03-07', principal: 8_000_000, interest: 10_000 });
  const imported = { ...loan, ...opening };
  const state = replayPayments(imported, []).state;
  assert.equal(state.outstandingPrincipalPaise, 8_000_000);
  assert.equal(state.outstandingInterestPaise, 10_000);
  assert.equal(state.lastPaymentDate, '2026-03-07');
  assert.equal(balanceOn({ ...imported, ...state }, '2026-03-08').interest, 130_000);
});
