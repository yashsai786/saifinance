import { Router } from 'express';
import { db } from './firebase.js';

export const accessAdminRouter = Router();
const users = db.collection('users');

accessAdminRouter.use((request, response, next) => {
  if (request.role !== 'admin') return response.status(403).json({ error: 'Administrator access required' });
  next();
});

accessAdminRouter.get('/users', async (_request, response) => {
  const snapshot = await users.get();
  response.json({
    users: snapshot.docs.map((doc) => ({
      id: doc.id,
      email: doc.get('email') ?? null,
      role: ['admin', 'staff'].includes(doc.get('role')) ? doc.get('role') : null,
    })),
  });
});

accessAdminRouter.patch('/users/:uid', async (request, response) => {
  const uid = request.params.uid;
  const { role } = request.body ?? {};
  if (!uid || uid.includes('/') || uid.length > 128 || !['staff', null].includes(role)) {
    return response.status(400).json({ error: 'Select staff or no access' });
  }

  const result = await db.runTransaction(async (transaction) => {
    const actor = await transaction.get(users.doc(request.identity.uid));
    if (actor.get('role') !== 'admin') return 403;
    const target = await transaction.get(users.doc(uid));
    if (!target.exists) return 404;
    if (target.get('role') === 'admin' || uid === request.identity.uid) return 409;
    transaction.update(target.ref, { role, roleUpdatedBy: actor.id, roleUpdatedAt: new Date().toISOString() });
    return 204;
  });

  if (result === 403) return response.status(403).json({ error: 'Administrator access required' });
  if (result === 404) return response.status(404).json({ error: 'User not found' });
  if (result === 409) return response.status(409).json({ error: 'Administrator roles are managed in Firebase' });
  response.sendStatus(204);
});
