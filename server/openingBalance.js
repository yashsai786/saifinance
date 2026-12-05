import { balanceOn, monthlyInterest } from './paymentMath.js';

export function openingLoanState(loan, opening) {
  if (!opening) return null;
  const fixed = loan.plan === 'fixedEmi';
  const paidEmis = fixed ? opening.paidEmis : 0;
  const cycles = balanceOn({ ...loan, outstandingPrincipalPaise: loan.principalPaise }, opening.date).cycles;
  if (fixed && (!Number.isInteger(paidEmis) || paidEmis < 0 || paidEmis > cycles || paidEmis >= loan.months)) return null;

  const principal = fixed
    ? loan.principalPaise - Math.floor(loan.principalPaise / loan.months) * paidEmis
    : opening.principal;
  const interest = opening.interest;
  if (!Number.isSafeInteger(principal) || principal < 0 || principal > loan.principalPaise ||
      !Number.isSafeInteger(interest) || interest < 0 || interest > 100_000_000_000 ||
      (principal === 0 && interest === 0)) return null;
  const fullInterest = monthlyInterest(loan.principalPaise, loan.monthlyRateBasisPoints);
  if (fixed && interest > fullInterest * (cycles - paidEmis)) return null;

  return {
    openingBalance: { date: opening.date, principal, interest, paidEmis, cycles },
    outstandingPrincipalPaise: principal,
    outstandingInterestPaise: interest,
    interestCycles: cycles,
    cycleInterestPaise: fixed ? fullInterest : monthlyInterest(principal, loan.monthlyRateBasisPoints),
    lastPaymentDate: opening.date,
  };
}
