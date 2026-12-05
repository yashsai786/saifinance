import assert from 'node:assert/strict';
import test from 'node:test';
import { anniversary, balanceOn } from '../server/paymentMath.js';
import { installmentSchedule } from '../server/installments.js';

const loan = {
  loanDate: '2026-01-07', plan: 'monthlyInterest', monthlyRateBasisPoints: 150,
  principalPaise: 10_000_000, outstandingPrincipalPaise: 10_000_000, status: 'active',
};

test('a full extra cycle starts the day after the due date', () => {
  assert.equal(balanceOn(loan, '2026-02-07').interest, 150_000);
  assert.equal(balanceOn(loan, '2026-02-08').interest, 300_000);
});

test('part-payments reduce subsequent non-EMI interest', () => {
  const reduced = { ...loan, outstandingPrincipalPaise: 8_000_000, outstandingInterestPaise: 0, interestCycles: 1 };
  assert.equal(balanceOn(reduced, '2026-02-08').interest, 120_000);
  assert.equal(balanceOn({ ...reduced, plan: 'interestAtClosure' }, '2026-02-08').interest, 120_000);
  assert.equal(balanceOn({ ...reduced, plan: 'fixedEmi', months: 10 }, '2026-02-08').interest, 150_000);
});

test('month-end due dates clamp and then return to the original day', () => {
  assert.equal(anniversary('2026-01-31', 1), '2026-02-28');
  assert.equal(anniversary('2026-01-31', 2), '2026-03-31');
});

test('fixed EMI applies payments to installments and cancels open rows on closure', () => {
  const fixed = { ...loan, plan: 'fixedEmi', months: 10 };
  const payments = [{ principalPaise: 1_500_000, interestPaise: 150_000 }];
  const schedule = installmentSchedule(fixed, payments);
  assert.equal(schedule.length, 10);
  assert.deepEqual(schedule[0], {
    number: 1, dueDate: '2026-02-07', principal: 1_000_000, interest: 150_000, remaining: 0, status: 'paid',
  });
  assert.equal(schedule[1].remaining, 650_000);
  const closed = installmentSchedule({ ...fixed, status: 'closed' }, payments);
  assert.equal(closed[0].status, 'paid');
  assert.ok(closed.slice(1).every((entry) => entry.status === 'cancelled' && entry.remaining === 0));
});

test('final EMI accounts for any remaining principal paise', () => {
  const fixed = { ...loan, principalPaise: 100_001, plan: 'fixedEmi', months: 3 };
  const schedule = installmentSchedule(fixed, []);
  assert.equal(schedule.reduce((sum, entry) => sum + entry.principal, 0), fixed.principalPaise);
  assert.ok(schedule.every((entry) => entry.interest === 1500));
});
import { allocatePayment } from '../server/paymentMath.js';

test('regular allocations retain remaining balances without write-offs', () => {
  assert.deepEqual(allocatePayment({ principal: 10000, interest: 150 }, 2000, 100, false), {
    receivedPaise: 2100, badDebtPaise: 0, waivedInterestPaise: 0,
    outstandingPrincipalPaise: 8000, outstandingInterestPaise: 50,
  });
});

test('settlement zeroes balances and records both shortfalls separately', () => {
  assert.deepEqual(allocatePayment({ principal: 90000, interest: 3000 }, 85000, 1000, true), {
    receivedPaise: 86000, badDebtPaise: 5000, waivedInterestPaise: 2000,
    outstandingPrincipalPaise: 0, outstandingInterestPaise: 0,
  });
});

test('allocation cannot exceed either outstanding component', () => {
  assert.equal(allocatePayment({ principal: 100, interest: 10 }, 101, 0, true), null);
  assert.equal(allocatePayment({ principal: 100, interest: 10 }, 0, 11, false), null);
});
import { matchesPaymentPreview } from '../server/paymentMath.js';

test('stale payment previews cannot silently approve a different write-off', () => {
  const current = { principal: 8000000, interest: 120000 };
  assert.equal(matchesPaymentPreview(current, { principal: 10000000, interest: 150000 }), false);
  assert.equal(matchesPaymentPreview(current, { principal: 8000000, interest: 120000 }), true);
  assert.equal(matchesPaymentPreview(current, null), false);
});
