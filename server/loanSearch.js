export function newestLoanFirst(a, b) {
  return b.loanDate.localeCompare(a.loanDate) ||
    (b.createdAt ?? '').localeCompare(a.createdAt ?? '') ||
    a.id.localeCompare(b.id);
}

export function loanAmountInPaise(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const paise = Math.round(Number(value) * 100);
  return Number.isSafeInteger(paise) && paise > 0 && paise <= 100_000_000_000 ? paise : null;
}

export function loanMatches(loan, amount, date) {
  return (!amount || loan.principalPaise === loanAmountInPaise(amount)) &&
    (!date || loan.loanDate === date);
}
