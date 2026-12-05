import { Router } from 'express';
import { db } from './firebase.js';
import { paymentState, replayPayments } from './loanLedger.js';
import { installmentSchedule } from './installments.js';
import { allocatePayment, balanceOn, businessDate, matchesPaymentPreview, paymentDate } from './paymentMath.js';

export const paymentsRouter = Router();

paymentsRouter.param('loanId', (request, response, next, value) => {
  if (!/^[A-Za-z0-9]{20}$/.test(value)) return response.status(404).json({ error: 'Loan not found' });
  next();
});

const loanRef = (request) => db.collection('loans').doc(request.params.loanId);
const validDate = (value) => paymentDate(value) && value >= '1900-01-01' && value <= businessDate();
const validAmount = (value) => Number.isSafeInteger(value) && value >= 0;

paymentsRouter.get('/:loanId/payments', async (request, response) => {
  const date = request.query.date ?? businessDate();
  if (!validDate(date)) return response.status(400).json({ error: 'Enter a valid payment date up to today' });
  const ref = loanRef(request);
  const snapshot = await ref.get();
  if (!snapshot.exists) return response.status(404).json({ error: 'Loan not found' });
  const loan = snapshot.data();
  if (loan.status === 'active' && date < (loan.lastPaymentDate ?? loan.loanDate)) {
    return response.status(400).json({ error: 'Payment date cannot precede the loan or its last payment' });
  }
  const history = await ref.collection('payments').orderBy('createdAt', 'desc').get();
  const balance = loan.status === 'active' ? balanceOn(loan, date) : { principal: 0, interest: 0 };
  const payments = history.docs.map((doc) => doc.data());
  response.json({ balance, status: loan.status, canReverse: request.role === "admin", payments, installments: installmentSchedule(loan, payments) });
});

paymentsRouter.get('/:loanId/payments/:paymentId', async (request, response) => {
  const { paymentId } = request.params;
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return response.status(404).json({ error: 'Payment not found' });
  const ref = loanRef(request);
  const [loan, payment] = await Promise.all([ref.get(), ref.collection('payments').doc(paymentId).get()]);
  if (!loan.exists || !payment.exists) return response.status(404).json({ error: 'Payment not found' });
  const customerId = loan.get('customerId');
  const customer = await db.collection('customers').doc(customerId).get();
  const { createdBy, createdAt, ...details } = payment.data();
  response.json({ ...details, customerId, customerName: customer.get('name') ?? 'Customer' });
});

paymentsRouter.post('/:loanId/payments', async (request, response) => {
  const { date, principalPaise, interestPaise, closeLoan, requestId, expectedBalance } = request.body ?? {};
  if (!validDate(date) || !validAmount(principalPaise) || !validAmount(interestPaise) ||
      typeof closeLoan !== 'boolean' || typeof requestId !== 'string' || !/^[0-9a-f-]{36}$/i.test(requestId) ||
      (!closeLoan && principalPaise + interestPaise === 0)) {
    return response.status(400).json({ error: 'Check the payment date and amounts' });
  }
  const ref = loanRef(request);
  const payment = ref.collection('payments').doc(requestId);
  const result = await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) return { status: 404, error: 'Loan not found' };
    const existing = await tx.get(payment);
    if (existing.exists) {
      const record = existing.data();
      if (record.reversal) return { status: 409, error: 'This payment was reversed. Create a new payment to correct it.' };
      if (record.date !== date || record.principalPaise !== principalPaise ||
          record.interestPaise !== interestPaise || record.closeLoan !== closeLoan) {
        return { status: 409, error: 'Payment reference already used' };
      }
      return { status: 200, record };
    }
    const loan = snapshot.data();
    if (loan.status !== 'active') return { status: 409, error: 'This loan is already closed' };
    if (date < (loan.lastPaymentDate ?? loan.loanDate)) {
      return { status: 400, error: 'Payment date cannot precede the loan or its last payment' };
    }
    const balance = balanceOn(loan, date);
    if (!matchesPaymentPreview(balance, expectedBalance)) {
      return { status: 409, error: 'Balance changed. Review the updated amounts before saving.' };
    }
    const allocation = allocatePayment(balance, principalPaise, interestPaise, closeLoan);
    if (!allocation) {
      return { status: 400, error: 'Allocation exceeds the outstanding balance' };
    }

    const record = {
      id: requestId, date, principalPaise, interestPaise, closeLoan,
      receivedPaise: allocation.receivedPaise,
      badDebtPaise: allocation.badDebtPaise,
      waivedInterestPaise: allocation.waivedInterestPaise,
      createdBy: request.identity.uid,
      createdAt: new Date().toISOString(),
      ledgerSequence: (loan.paymentSequence ?? 0) + 1,
    };
    tx.create(payment, record);
    tx.update(ref, { ...paymentState(loan, balance, allocation, date, closeLoan), paymentSequence: record.ledgerSequence });
    return { status: 201, record };
  });
  if (result.error) return response.status(result.status).json({ error: result.error });
  response.status(result.status).json(result.record);
});

paymentsRouter.post('/:loanId/payments/:paymentId/reversal', async (request, response) => {
  if (request.role !== 'admin') return response.status(403).json({ error: 'Administrator access required' });
  const { paymentId } = request.params;
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return response.status(404).json({ error: 'Payment not found' });
  const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : '';
  if (!reason || reason.length > 500) return response.status(400).json({ error: 'Enter a reversal reason up to 500 characters' });

  const ref = loanRef(request);
  const collection = ref.collection('payments');
  const result = await db.runTransaction(async (tx) => {
    const actor = await tx.get(db.collection('users').doc(request.identity.uid));
    if (actor.get('role') !== 'admin') return { status: 403, error: 'Administrator access required' };
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) return { status: 404, error: 'Loan not found' };
    const history = await tx.get(collection);
    const original = history.docs.find((doc) => doc.id === paymentId);
    if (!original) return { status: 404, error: 'Payment not found' };
    const record = original.data();
    if (record.reversal) return { status: 200, reversal: record.reversal };

    const loan = snapshot.data();
    if (record.closeLoan && loan.collateralReturnedAt) {
      return { status: 409, error: 'Collateral is marked returned. Correct the collateral return record before reopening the loan.' };
    }
    const { state, conflict } = replayPayments(loan, history.docs.filter((doc) => doc.id !== paymentId).map((doc) => doc.data()));
    if (conflict) {
      return { status: 409, error: 'This correction would change a later payment or settlement dated ' + conflict.date + '. Reverse that entry first.' };
    }

    const reversal = { reason, at: new Date().toISOString(), by: request.identity.uid };
    tx.update(original.ref, { reversal });
    tx.update(ref, state);
    return { status: 201, reversal };
  });
  if (result.error) return response.status(result.status).json({ error: result.error });
  response.status(result.status).json({ reversal: result.reversal });
});
