import { Router } from 'express';
import { newestLoanFirst } from './loanSearch.js';
import { openingLoanState } from './openingBalance.js';
import { db } from './firebase.js';
import { businessDate, paymentDate } from './paymentMath.js';

export const loansRouter = Router();
const loans = db.collection('loans');
const customers = db.collection('customers');
const collateralTypes = ['gold', 'silver', 'vehicle', 'house', 'unsecured', 'other'];
const plans = ['monthlyInterest', 'interestAtClosure', 'fixedEmi'];

loansRouter.param('customerId', async (request, response, next, id) => {
  if (!/^[A-Za-z0-9]{20}$/.test(id) || !(await customers.doc(id).get()).exists) {
    return response.status(404).json({ error: 'Customer not found' });
  }
  next();
});

function customerLoans(customerId) {
  return loans.where('customerId', '==', customerId);
}

loansRouter.get('/loan-search', async (request, response) => {
  const { name = '', amountPaise } = request.query;
  if (typeof name !== 'string' || name.length > 100 ||
      (amountPaise !== undefined && (typeof amountPaise !== 'string' || !/^\d{1,12}$/.test(amountPaise) ||
      Number(amountPaise) < 1 || Number(amountPaise) > 100_000_000_000))) {
    return response.status(400).json({ error: 'Enter a valid customer name or loan amount' });
  }

  const prefix = name.trim().toLowerCase();
  if (!prefix && amountPaise === undefined) return response.status(400).json({ error: 'Enter a customer name or loan amount' });

  const selected = [];
  if (amountPaise !== undefined) {
    const matching = await loans.where('principalPaise', '==', Number(amountPaise)).get();
    const ids = [...new Set(matching.docs.map((doc) => doc.get('customerId')))];
    const names = new Map();
    for (let i = 0; i < ids.length; i += 100) {
      const entries = await db.getAll(...ids.slice(i, i + 100).map((id) => customers.doc(id)));
      for (const entry of entries) {
        const customerName = entry.get('name') ?? 'Customer';
        if (!prefix || (entry.get('nameKey') ?? customerName.toLowerCase()).startsWith(prefix)) names.set(entry.id, customerName);
      }
    }
    for (const doc of matching.docs) {
      const customerName = names.get(doc.get('customerId'));
      if (customerName) selected.push(loanMatch(doc, customerName));
    }
  } else {
    const matches = await customers.where('nameKey', '>=', prefix).where('nameKey', '<=', prefix + '\uf8ff').get();
    for (let i = 0; i < matches.docs.length; i += 20) {
      const batches = await Promise.all(matches.docs.slice(i, i + 20).map(async (customer) => {
        const snapshot = await customerLoans(customer.id).get();
        return snapshot.docs.map((doc) => loanMatch(doc, customer.get('name')));
      }));
      for (const batch of batches) selected.push(...batch);
    }
  }
  response.json({ loans: selected.sort(newestLoanFirst) });
});

function loanMatch(doc, customerName) {
  const { customerId, principalPaise, collateralType, loanDate, status, createdAt } = doc.data();
  return { id: doc.id, customerId, customerName, principalPaise, collateralType, loanDate, status, createdAt };
}

loansRouter.get('/:customerId/loans', async (request, response) => {
  const snapshot = await customerLoans(request.params.customerId).get();
  const records = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  records.sort(newestLoanFirst);
  response.json({ loans: records });
});

loansRouter.post('/:customerId/loans', async (request, response) => {
  const {
    principalPaise, monthlyRateBasisPoints, loanDate, plan, collateralType,
    weightGrams, collateralDescription, months, openingBalance,
  } = request.body ?? {};
  const metal = collateralType === 'gold' || collateralType === 'silver';
  const fixedEmi = plan === 'fixedEmi';

  if (!Number.isSafeInteger(principalPaise) || principalPaise < 1 || principalPaise > 100_000_000_000 ||
      !Number.isInteger(monthlyRateBasisPoints) || monthlyRateBasisPoints < 0 || monthlyRateBasisPoints > 10000 ||
      !paymentDate(loanDate) || loanDate < '1900-01-01' || loanDate > businessDate() || !plans.includes(plan) || !collateralTypes.includes(collateralType) ||
      (metal && (!Number.isFinite(weightGrams) || weightGrams <= 0)) ||
      (fixedEmi && (!Number.isInteger(months) || months < 1 || months > 600 || months > principalPaise)) ||
      (collateralDescription !== undefined && (typeof collateralDescription !== 'string' || collateralDescription.length > 500))) {
    return response.status(400).json({ error: 'Check the loan amount, date, ROI, tenure and collateral details' });
  }

  const fields = {
    customerId: request.params.customerId,
    principalPaise,
    outstandingPrincipalPaise: principalPaise,
    monthlyRateBasisPoints,
    loanDate,
    plan,
    collateralType,
    weightGrams: metal ? weightGrams : null,
    collateralDescription: collateralType === 'unsecured' ? '' : collateralDescription?.trim() ?? '',
    months: fixedEmi ? months : null,
    status: 'active',
    createdAt: new Date().toISOString(),
    createdBy: request.identity.uid,
  };

  if (openingBalance !== undefined) {
    const date = openingBalance?.date;
    if (!paymentDate(date) || date < loanDate || date > businessDate() || loanDate >= businessDate()) {
      return response.status(400).json({ error: 'Opening balance date must be between the original loan date and today' });
    }
    const opening = openingLoanState(fields, openingBalance);
    if (!opening) return response.status(400).json({ error: 'Check the remaining principal, pending interest and number of paid EMIs' });
    Object.assign(fields, opening);
  }
  const doc = await loans.add(fields);
  response.status(201).json({ id: doc.id, ...fields });
});
