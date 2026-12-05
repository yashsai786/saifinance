import { Router } from 'express';
import { db } from './firebase.js';
import { anniversary, balanceOn } from './paymentMath.js';
import { installmentSchedule } from './installments.js';

export const reportsRouter = Router();

reportsRouter.get('/dues', async (_request, response) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const snapshot = await db.collection('loans').where('status', '==', 'active').get();

  const candidates = await Promise.all(snapshot.docs.map(async (doc) => {
    const loan = doc.data();
    if (loan.loanDate > today || loan.lastPaymentDate > today || loan.plan === 'interestAtClosure') return null;

    let dueDate;
    let duePaise;
    if (loan.plan === 'fixedEmi') {
      const entries = await doc.ref.collection('payments').get();
      const due = installmentSchedule(loan, entries.docs.map((payment) => payment.data()))
        .filter((installment) => installment.status === 'pending' && installment.dueDate <= today);
      dueDate = due[0]?.dueDate;
      duePaise = due.reduce((total, installment) => total + installment.remaining, 0);
    } else {
      const balance = balanceOn(loan, today);
      const currentDue = anniversary(loan.loanDate, balance.cycles);
      const basis = loan.outstandingPrincipalPaise;
      const currentInterest = (loan.cycleInterestPaise ?? Math.round(loan.principalPaise * loan.monthlyRateBasisPoints / 10000));
      const newestCharge = balance.cycles > (loan.interestCycles ?? 1)
        ? Math.round(basis * loan.monthlyRateBasisPoints / 10000) : currentInterest;
      duePaise = Math.max(0, balance.interest - (currentDue > today ? newestCharge : 0));
      dueDate = currentDue <= today ? currentDue : anniversary(loan.loanDate, balance.cycles - 1);
    }

    if (!duePaise) return null;
    const customer = await db.collection('customers').doc(loan.customerId).get();
    return { id: doc.id, customerId: loan.customerId, name: customer.get('name') ?? 'Customer', dueDate, duePaise };
  }));

  response.json({ today, dues: candidates.filter(Boolean).sort((a, b) => a.dueDate.localeCompare(b.dueDate)) });
});
