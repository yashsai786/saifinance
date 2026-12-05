import assert from 'node:assert/strict';
import test from 'node:test';
import { statementCsv } from '../src/statementCsv.js';

test('statement export quotes names and preserves paise in the spreadsheet values', () => {
  const csv = statementCsv({
    name: 'Kamlesh, "Demo"', date: '2026-12-05',
    loans: [{
      id: 'loan-id', loanDate: '2026-11-05', collateralType: 'gold', status: 'active',
      principalPaise: 10000000, balance: { principal: 8000000, interest: 120000 },
      payments: [{
        date: '2026-12-05', principalPaise: 2000000, interestPaise: 150000,
        receivedPaise: 2150000, badDebtPaise: 0, waivedInterestPaise: 0,
      }],
    }],
    totals: { principal: 2000000, interest: 150000, received: 2150000, badDebt: 0, waivedInterest: 0 },
  });
  assert.ok(csv.includes('"Kamlesh, ""Demo"""'));
  assert.ok(csv.includes('"20000.00","1500.00","21500.00"'));
  assert.ok(csv.includes('"80000.00","1200.00"'));
});

test('values that spreadsheet apps may interpret as formulas are escaped', () => {
  const csv = statementCsv({
    name: ' =1+1', date: '2026-12-05', loans: [],
    totals: { principal: 0, interest: 0, received: 0, badDebt: 0, waivedInterest: 0 },
  });
  assert.ok(csv.startsWith('"Customer","\' =1+1"'));
});
