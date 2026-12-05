import { auth } from './firebase.js';

export async function requestApi(path, options = {}, format = "json") {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Please sign in again.');
  const response = await fetch('/api' + path, {
    ...options,
    headers: { Authorization: 'Bearer ' + token, ...options.headers },
  });
  if (response.status === 204) return null;
  if (format === "photo" && response.status === 404) return null;
  if (format === "photo" && response.ok) return response.blob();
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error ?? 'Request failed'), { status: response.status });
  return data;
}
