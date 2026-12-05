import React, { useEffect, useState } from 'react';
import { requestApi } from './api.js';

export function CollateralPhoto({ loanId }) {
  const endpoint = '/loans/' + loanId + '/collateral-photo';
  const [photo, setPhoto] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let url;
    requestApi(endpoint, { signal: controller.signal }, 'photo')
      .then((blob) => {
        if (!controller.signal.aborted) {
          url = blob ? URL.createObjectURL(blob) : '';
          setPhoto(url);
        }
      })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [endpoint, revision]);

  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    if (file.size > 8 * 1024 * 1024) {
      setError('Choose a JPEG or PNG up to 8 MB.');
      return;
    }
    setBusy(true);
    try {
      await requestApi(endpoint, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    setError('');
    setBusy(true);
    try {
      await requestApi(endpoint, { method: 'DELETE' });
      setPhoto('');
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-2 space-y-2">
    {photo && <img className="max-h-36 rounded" src={photo} alt="Pledged collateral" />}
    <label className="block text-sm">Collateral photo (JPEG or PNG, up to 8 MB)
      <input className="block max-w-full" type="file" accept="image/jpeg,image/png" disabled={busy} onChange={upload} />
    </label>
    {photo && <button className="text-sm text-red-700 underline" type="button" disabled={busy} onClick={removePhoto}>Remove photo</button>}
    {busy && <p role="status">Saving photo…</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </div>;
}
