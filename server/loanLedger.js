import { openingLoanState } from './openingBalance.js';
import { allocatePayment, balanceOn, monthlyInterest } from './paymentMath.js';

export function paymentState(loan, balance, allocation, date, closeLoan) {
  return {
    status: closeLoan ? 'closed' : 'active',
    outstandingPrincipalPaise: allocation.outstandingPrincipalPaise,
    outstandingInterestPaise: allocation.outstandingInterestPaise,
    interestCycles: balance.cycles,
    cycleInterestPaise: balance.cycles > (loan.interestCycles ?? 1)
      ? monthlyInterest(loan.plan === 'fixedEmi' ? loan.principalPaise : balance.principal, loan.monthlyRateBasisPoints)
      : loan.cycleInterestPaise ?? monthlyInterest(loan.principalPaise, loan.monthlyRateBasisPoints),
    lastPaymentDate: date,
    ...(closeLoan ? { closedAt: date } : {}),
  };
}

export function replayPayments(loan, payments) {
  const firstInterest = monthlyInterest(loan.principalPaise, loan.monthlyRateBasisPoints);
  let state = {
    status: 'active',
    outstandingPrincipalPaise: loan.principalPaise,
    outstandingInterestPaise: firstInterest,
    interestCycles: 1,
    cycleInterestPaise: firstInterest,
    lastPaymentDate: null,
    closedAt: null,
  };

  if (loan.openingBalance) state = { ...state, ...openingLoanState(loan, loan.openingBalance) };
  const entries = payments.filter((payment) => !payment.reversal).sort((a, b) =>
    a.date.localeCompare(b.date) ||
    ((a.ledgerSequence ?? 0) - (b.ledgerSequence ?? 0)) ||
    a.createdAt.localeCompare(b.createdAt) ||
    Number(a.closeLoan) - Number(b.closeLoan) ||
    a.id.localeCompare(b.id));

  for (const payment of entries) {
    if (state.status === 'closed' || payment.date < (state.lastPaymentDate ?? loan.loanDate)) return { conflict: payment };
    const balance = balanceOn({ ...loan, ...state }, payment.date);
    const allocation = allocatePayment(balance, payment.principalPaise, payment.interestPaise, payment.closeLoan);
    if (!allocation || (payment.closeLoan && (
      allocation.badDebtPaise !== payment.badDebtPaise ||
      allocation.waivedInterestPaise !== payment.waivedInterestPaise
    ))) return { conflict: payment };
    state = { ...state, ...paymentState({ ...loan, ...state }, balance, allocation, payment.date, payment.closeLoan) };
  }
  return { state };
}
