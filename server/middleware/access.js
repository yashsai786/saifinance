import { auth, db } from '../firebase.js';

export async function authenticate(request, response, next) {
  const token = request.get('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) return response.status(401).json({ error: 'Sign-in required' });

  try {
    request.identity = await auth.verifyIdToken(token, true);
  } catch (error) {
    const invalidTokenCodes = [
      'auth/argument-error', 'auth/invalid-id-token', 'auth/id-token-expired',
      'auth/id-token-revoked', 'auth/user-disabled', 'auth/user-not-found',
    ];
    if (invalidTokenCodes.includes(error.code)) {
      return response.status(401).json({ error: 'Invalid session' });
    }
    return next(error);
  }

  const profile = db.collection('users').doc(request.identity.uid);
  const snapshot = await profile.get();
  let role = snapshot.get('role');

  if (!snapshot.exists) {
    role = await db.runTransaction(async (transaction) => {
      const current = await transaction.get(profile);
      if (current.exists) return current.get('role');
      transaction.create(profile, { email: request.identity.email ?? null, role: null });
      return null;
    });
  }

  request.role = role === 'admin' || role === 'staff' ? role : null;
  response.set('Cache-Control', 'no-store');
  next();
}

export function requireRole(request, response, next) {
  if (request.role === null) {
    return response.status(403).json({ error: 'Not authorized', role: null });
  }
  next();
}
