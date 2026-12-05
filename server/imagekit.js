import { createHmac, randomUUID } from 'node:crypto';

function settings() {
  const key = process.env.IMAGEKIT_PRIVATE_KEY?.trim();
  const endpoint = process.env.IMAGEKIT_URL_ENDPOINT?.trim().replace(/\/+$/, '');
  if (!key || !/^https:\/\/ik\.imagekit\.io\/[A-Za-z0-9]+$/.test(endpoint ?? '')) {
    throw Object.assign(new Error('ImageKit is not configured'), { status: 503 });
  }
  return { key, endpoint };
}

const basic = (key) => 'Basic ' + Buffer.from(key + ':').toString('base64');

export function signedPhotoUrl(endpoint, key, filePath, expiresAt) {
  if (!/^\/sai-finance-collateral\/[A-Za-z0-9_.-]+\.(jpg|png)$/.test(filePath)) {
    throw new Error('Invalid ImageKit photo path');
  }
  const signature = createHmac('sha1', key).update(filePath.slice(1) + expiresAt).digest('hex');
  return endpoint + filePath + '?ik-t=' + expiresAt + '&ik-s=' + signature;
}

export async function uploadPhoto(bytes, contentType) {
  const { key } = settings();
  const form = new FormData();
  const name = randomUUID() + (contentType === 'image/jpeg' ? '.jpg' : '.png');
  form.set('file', new Blob([bytes], { type: contentType }), name);
  form.set('fileName', name);
  form.set('folder', '/sai-finance-collateral');
  form.set('isPrivateFile', 'true');
  const response = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
    method: 'POST', body: form, headers: { Authorization: basic(key) },
    redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Object.assign(new Error('ImageKit upload failed'), { status: 502 });
  const { fileId, filePath } = await response.json();
  if (!fileId || !filePath) throw Object.assign(new Error('Invalid ImageKit upload response'), { status: 502 });
  return { fileId, filePath, contentType };
}

export async function downloadPhoto(filePath) {
  const { key, endpoint } = settings();
  const url = signedPhotoUrl(endpoint, key, filePath, Math.floor(Date.now() / 1000) + 60);
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw Object.assign(new Error('ImageKit download failed'), { status: 502 });
  return Buffer.from(await response.arrayBuffer());
}

export async function deletePhoto(fileId) {
  const { key } = settings();
  const response = await fetch('https://api.imagekit.io/v1/files/' + encodeURIComponent(fileId), {
    method: 'DELETE', headers: { Authorization: basic(key) },
    redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok && response.status !== 404) {
    throw Object.assign(new Error('ImageKit delete failed'), { status: 502 });
  }
}
