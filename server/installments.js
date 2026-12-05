import { anniversary, monthlyInterest } from './paymentMath.js';

export function installmentSchedule(loan, payments) {
  if (loan.plan !== 'fixedEmi') return [];
  const interest = monthlyInterest(loan.principalPaise, loan.monthlyRateBasisPoints);
  const regularPrincipal = Math.floor(loan.principalPaise / loan.months);
  const opening = loan.openingBalance;
  let principalPaid = opening ? loan.principalPaise - opening.principal : 0;
  let interestPaid = opening ? interest * opening.cycles - opening.interest : 0;
  for (const payment of payments) {
    if (payment.closeLoan || payment.reversal) continue;
    principalPaid += payment.principalPaise;
    interestPaid += payment.interestPaise;
  }

  return Array.from({ length: loan.months }, (_, index) => {
    const principal = index === loan.months - 1
      ? loan.principalPaise - regularPrincipal * index
      : regularPrincipal;
    const paidPrincipal = Math.min(principalPaid, principal);
    const paidInterest = Math.min(interestPaid, interest);
    principalPaid -= paidPrincipal;
    interestPaid -= paidInterest;
    const remaining = principal - paidPrincipal + interest - paidInterest;
    return {
      number: index + 1,
      dueDate: anniversary(loan.loanDate, index + 1),
      principal,
      interest,
      remaining: loan.status === 'closed' ? 0 : remaining,
      status: remaining === 0 ? 'paid' : loan.status === 'closed' ? 'cancelled' : 'pending',
    };
  });
}
