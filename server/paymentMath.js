export function paymentDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function anniversary(start, offset) {
  const [year, month, day] = start.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + offset, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + offset, Math.min(day, last))).toISOString().slice(0, 10);
}

export const monthlyInterest = (principal, rate) => Math.round(principal * rate / 10000);

export function balanceOn(loan, date) {
  let cycles = loan.interestCycles ?? 1;
  let interest = loan.outstandingInterestPaise ??
    Math.round(loan.principalPaise * loan.monthlyRateBasisPoints / 10000);
  const fixed = loan.plan === 'fixedEmi';
  const principal = loan.outstandingPrincipalPaise;
  const basis = fixed ? loan.principalPaise : principal;
  const perMonth = Math.round(basis * loan.monthlyRateBasisPoints / 10000);
  while ((!fixed || cycles < loan.months) && date > anniversary(loan.loanDate, cycles)) {
    interest += perMonth;
    cycles += 1;
  }
  return { principal, interest, cycles };
}

export function allocatePayment(balance, principalPaise, interestPaise, closeLoan) {
  if (principalPaise > balance.principal || interestPaise > balance.interest) return null;
  const principalLeft = balance.principal - principalPaise;
  const interestLeft = balance.interest - interestPaise;
  return {
    receivedPaise: principalPaise + interestPaise,
    badDebtPaise: closeLoan ? principalLeft : 0,
    waivedInterestPaise: closeLoan ? interestLeft : 0,
    outstandingPrincipalPaise: closeLoan ? 0 : principalLeft,
    outstandingInterestPaise: closeLoan ? 0 : interestLeft,
  };
}

export const businessDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

export function matchesPaymentPreview(balance, preview) {
  if (preview === undefined) return true;
  return preview?.principal === balance.principal && preview?.interest === balance.interest;
}
