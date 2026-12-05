const header = ['Date', 'Entry', 'Loan ID', 'Collateral', 'Loan status', 'Disbursed (INR)',
  'Principal received (INR)', 'Interest received (INR)', 'Total received (INR)',
  'Principal written off (INR)', 'Interest waived (INR)', 'Principal outstanding (INR)', 'Interest outstanding (INR)', 'Reversal reason'];

function csvCell(value) {
  let text = String(value ?? '');
  if (/^\s*[=+\-@]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

const rupees = (paise) => (paise / 100).toFixed(2);

export function statementCsv(statement) {
  const rows = [['Customer', statement.name], ['Statement as of', statement.date], [], header];
  for (const loan of statement.loans) {
    rows.push([loan.loanDate, 'Loan', loan.id, loan.collateralType, loan.status, rupees(loan.principalPaise),
      '', '', '', '', '', rupees(loan.balance.principal), rupees(loan.balance.interest)]);
    for (const payment of loan.payments) {
      rows.push([payment.date, payment.reversal ? 'Reversed payment' : 'Payment', loan.id, '', '', '', rupees(payment.principalPaise),
        rupees(payment.interestPaise), rupees(payment.receivedPaise), rupees(payment.badDebtPaise), rupees(payment.waivedInterestPaise), '', '', payment.reversal?.reason ?? '']);
    }
  }
  const total = statement.totals;
  rows.push([], [statement.date, 'Totals', '', '', '', '', rupees(total.principal), rupees(total.interest),
    rupees(total.received), rupees(total.badDebt), rupees(total.waivedInterest), '', '']);
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
