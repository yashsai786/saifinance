import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebase.js';

export const customersRouter = Router();
const customers = db.collection('customers');

function customerFields(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  if (!name || name.length > 100 || !/^\+?[\d ()-]{7,20}$/.test(phone)) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return { name, phone, nameKey: name.toLowerCase() };
}

function summary(id, { name, phone }) {
  return { id, name, phone };
}

customersRouter.get('/', async (request, response) => {
  const { search = '', after } = request.query;
  if (typeof search !== 'string' || search.length > 100 ||
      (after !== undefined && (typeof after !== 'string' || !/^[A-Za-z0-9]{20}$/.test(after)))) {
    return response.status(400).json({ error: 'Invalid search or page cursor' });
  }

  const prefix = search.trim().toLowerCase();
  let query = customers.orderBy('nameKey');
  if (prefix) query = query.where('nameKey', '>=', prefix).where('nameKey', '<=', prefix + '\uf8ff');
  if (after) {
    const cursor = await customers.doc(after).get();
    if (!cursor.exists) return response.status(400).json({ error: 'Invalid page cursor' });
    query = query.startAfter(cursor);
  }

  const page = await query.limit(26).get();
  const rows = page.docs.slice(0, 25);
  response.json({
    customers: rows.map((doc) => summary(doc.id, doc.data())),
    nextCursor: page.size > 25 ? rows.at(-1).id : null,
  });
});

customersRouter.post('/', async (request, response) => {
  const fields = customerFields(request.body);
  if (!fields) return response.status(400).json({ error: 'Enter a name and valid phone number' });
  const doc = await customers.add({
    ...fields,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  response.status(201).json(summary(doc.id, fields));
});

customersRouter.put('/:id', async (request, response) => {
  if (!/^[A-Za-z0-9]{20}$/.test(request.params.id)) {
    return response.status(404).json({ error: 'Customer not found' });
  }
  const fields = customerFields(request.body);
  if (!fields) return response.status(400).json({ error: 'Enter a name and valid phone number' });
  const doc = customers.doc(request.params.id);
  try {
    await doc.update({ ...fields, updatedAt: FieldValue.serverTimestamp() });
  } catch (error) {
    if (error.code === 5) return response.status(404).json({ error: 'Customer not found' });
    throw error;
  }
  response.json(summary(doc.id, fields));
});
