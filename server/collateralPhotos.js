import { Router } from 'express';
import express from 'express';
import { deletePhoto, downloadPhoto, uploadPhoto } from './imagekit.js';
import { db } from './firebase.js';

export const photosRouter = Router();
const readImage = express.raw({ type: ['image/jpeg', 'image/png'], limit: '8mb' });

photosRouter.param('loanId', (request, response, next, id) => {
  if (!/^[A-Za-z0-9]{20}$/.test(id)) return response.status(404).json({ error: 'Loan not found' });
  next();
});

function references(id) {
  const loan = db.collection('loans').doc(id);
  return { loan, photo: loan.collection('collateralPhotos').doc('primary') };
}

photosRouter.get('/:loanId/collateral-photo', async (request, response) => {
  const snapshot = await references(request.params.loanId).photo.get();
  if (!snapshot.exists) return response.status(404).json({ error: 'Photo not found' });
  const { contentType, bytes, filePath } = snapshot.data();
  const image = filePath ? await downloadPhoto(filePath) : Buffer.from(bytes);
  response.set('X-Content-Type-Options', 'nosniff').type(contentType).send(image);
});

photosRouter.put('/:loanId/collateral-photo', readImage, async (request, response) => {
  const bytes = request.body;
  if (!Buffer.isBuffer(bytes)) return response.status(400).json({ error: 'Upload a JPEG or PNG image' });
  const jpeg = bytes.length > 3 && bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const png = bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!jpeg && !png) return response.status(400).json({ error: 'Upload a valid JPEG or PNG image' });
  const { loan, photo } = references(request.params.loanId);
  const snapshot = await loan.get();
  if (!snapshot.exists) return response.status(404).json({ error: 'Loan not found' });
  const type = snapshot.get('collateralType');
  if (type !== 'gold' && type !== 'silver') return response.status(400).json({ error: 'Photo uploads are for gold and silver loans' });

  const uploaded = await uploadPhoto(bytes, jpeg ? 'image/jpeg' : 'image/png');
  let previous;
  try {
    previous = await db.runTransaction(async (transaction) => {
      const current = await transaction.get(photo);
      transaction.set(photo, uploaded);
      return current.get('fileId');
    });
  } catch (error) {
    await cleanUp(uploaded.fileId);
    throw error;
  }
  await cleanUp(previous);
  response.sendStatus(204);
});
async function cleanUp(fileId) {
  if (!fileId) return;
  try {
    await deletePhoto(fileId);
  } catch (error) {
    console.error('ImageKit photo cleanup failed', fileId, error.status ?? error.name);
  }
}

photosRouter.delete('/:loanId/collateral-photo', async (request, response) => {
  const { loan, photo } = references(request.params.loanId);
  if (!(await loan.get()).exists) return response.status(404).json({ error: 'Loan not found' });
  const current = await photo.get();
  if (current.exists) {
    if (current.get('fileId')) await deletePhoto(current.get('fileId'));
    try {
      await photo.delete({ lastUpdateTime: current.updateTime });
    } catch (error) {
      if (error.code !== 9 && error.code !== 5) throw error;
      return response.status(409).json({ error: 'The photo changed. Refresh and try again.' });
    }
  }
  response.sendStatus(204);
});

photosRouter.patch('/:loanId/collateral', async (request, response) => {
  const { loan } = references(request.params.loanId);
  const { returned } = request.body ?? {};
  if (typeof returned !== 'boolean') return response.status(400).json({ error: 'Specify whether collateral was returned' });
  const code = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(loan);
    if (!snapshot.exists) return 404;
    if (snapshot.get('status') !== 'closed' || snapshot.get('collateralType') === 'unsecured') return 409;
    transaction.update(loan, { collateralReturnedAt: returned ? snapshot.get('collateralReturnedAt') ?? new Date().toISOString() : null });
    return 204;
  });
  if (code === 404) return response.status(404).json({ error: 'Loan not found' });
  if (code === 409) return response.status(409).json({ error: 'Collateral returns can be recorded on closed secured loans' });
  response.sendStatus(204);
});
