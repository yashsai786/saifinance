import { Router } from 'express';
import { db } from './firebase.js';
import { balanceOn } from './paymentMath.js';

export const portfolioRouter = Router();
const loans = db.collection('loans');
const customers = db.collection('customers');
const businessDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

function loanSummary(id, loan, date) {
  const active = loan.status === 'active';
  const balance = active && loan.loanDate <= date
    ? balanceOn(loan, date)
    : { principal: active ? loan.outstandingPrincipalPaise : 0, interest: 0 };
  return {
    id, loanDate: loan.loanDate, status: loan.status, collateralType: loan.collateralType,
    principalPaise: loan.principalPaise, balance, collateralReturnedAt: loan.collateralReturnedAt ?? null,
  };
}

function paymentTotals(records) {
  return records.filter((record) => !record.reversal).reduce((totals, record) => ({
    received: totals.received + record.receivedPaise,
    principal: totals.principal + record.principalPaise,
    interest: totals.interest + record.interestPaise,
    badDebt: totals.badDebt + record.badDebtPaise,
    waivedInterest: totals.waivedInterest + record.waivedInterestPaise,
  }), { received: 0, principal: 0, interest: 0, badDebt: 0, waivedInterest: 0 });
}

portfolioRouter.get('/portfolio', async (_request, response) => {
  const date = businessDate();
  const [loanSnapshot, customerCount, paymentSnapshot] = await Promise.all([
    loans.get(), customers.count().get(), db.collectionGroup('payments').get(),
  ]);
  const records = loanSnapshot.docs.map((doc) => loanSummary(doc.id, doc.data(), date));
  response.json({
    date,
    customers: customerCount.data().count,
    activeLoans: records.filter((loan) => loan.status === 'active').length,
    closedLoans: records.filter((loan) => loan.status === 'closed').length,
    disbursed: records.reduce((sum, loan) => sum + loan.principalPaise, 0),
    principalOutstanding: records.reduce((sum, loan) => sum + loan.balance.principal, 0),
    interestOutstanding: records.reduce((sum, loan) => sum + loan.balance.interest, 0),
    payments: paymentTotals(paymentSnapshot.docs.map((doc) => doc.data())),
  });
});

portfolioRouter.get('/customers/:customerId/statement', async (request, response) => {
  const { customerId } = request.params;
  if (!/^[A-Za-z0-9]{20}$/.test(customerId)) return response.status(404).json({ error: 'Customer not found' });
  const customer = await customers.doc(customerId).get();
  if (!customer.exists) return response.status(404).json({ error: 'Customer not found' });

  const date = businessDate();
  const loanSnapshot = await loans.where('customerId', '==', customerId).get();
  const accounts = await Promise.all(loanSnapshot.docs.map(async (doc) => {
    const history = await doc.ref.collection('payments').orderBy('createdAt', 'desc').get();
    const payments = history.docs.map((payment) => {
      const { date: datePaid, principalPaise, interestPaise, receivedPaise, badDebtPaise, waivedInterestPaise, reversal } = payment.data();
      return { id: payment.id, date: datePaid, principalPaise, interestPaise, receivedPaise, badDebtPaise, waivedInterestPaise, reversal: reversal ?? null };
    });
    return { ...loanSummary(doc.id, doc.data(), date), payments };
  }));
  accounts.sort((a, b) => b.loanDate.localeCompare(a.loanDate));
  response.json({ date, name: customer.get('name'), loans: accounts, totals: paymentTotals(accounts.flatMap((loan) => loan.payments)) });
});
