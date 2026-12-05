import assert from 'node:assert/strict';
import test from 'node:test';
import { loanAmountInPaise, loanMatches, newestLoanFirst } from '../server/loanSearch.js';

test('exact amount search uses paise and rejects invalid rupee amounts', () => {
  assert.equal(loanAmountInPaise('12500.75'), 1250075);
  assert.equal(loanAmountInPaise('12500.755'), null);
  assert.equal(loanAmountInPaise('1e3'), null);
  assert.equal(loanAmountInPaise('0'), null);
  assert.equal(loanAmountInPaise('1000000000.01'), null);
});

test('loan filters can combine exact amount and original loan date', () => {
  const loan = { principalPaise: 500000, loanDate: '2026-12-04' };
  assert.equal(loanMatches(loan, '5000', '2026-12-04'), true);
  assert.equal(loanMatches(loan, '', '2026-12-04'), true);
  assert.equal(loanMatches(loan, '5000', '2026-12-05'), false);
  assert.equal(loanMatches(loan, '5000.01', ''), false);
});

test('loan rows sort by date taken, then use a stable tie-break', () => {
  const records = [
    { id: 'a', loanDate: '2026-12-01', createdAt: '2026-12-07T00:00:00Z' },
    { id: 'b', loanDate: '2026-12-02', createdAt: '2026-12-02T03:00:00Z' },
    { id: 'c', loanDate: '2026-12-02', createdAt: '2026-12-02T06:00:00Z' },
  ];
  assert.deepEqual(records.sort(newestLoanFirst).map((loan) => loan.id), ['c', 'b', 'a']);
});
