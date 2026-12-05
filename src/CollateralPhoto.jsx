import React, { useEffect, useState } from 'react';
import { requestApi } from './api.js';

function PhotoTile({ path, number, disabled, onDelete }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let url;
    requestApi(path, { signal: controller.signal }, 'photo')
      .then((blob) => {
        if (controller.signal.aborted) return;
        if (!blob) {
          setFailed(true);
          return;
        }
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);

  return (
    <li className="relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      {src ? <a href={src} target="_blank" rel="noreferrer" className="block h-full">
        <img className="h-full w-full object-cover" src={src} alt={'Collateral photo ' + number} />
      </a> : <span className="grid h-full place-items-center p-2 text-center text-xs text-slate-600">
        {failed ? 'Photo unavailable' : 'Loading photo…'}
      </span>}
      <button type="button" disabled={disabled} onClick={onDelete}
        aria-label={'Delete collateral photo ' + number} title="Delete photo"
        className="absolute right-1.5 top-1.5 grid size-8 place-items-center rounded-full bg-red-700 text-xl leading-none text-white shadow hover:bg-red-800 disabled:opacity-50">
        ×
      </button>
    </li>
  );
}

export function CollateralPhoto({ loanId }) {
  const endpoint = '/loans/' + loanId + '/collateral-photos';
  const [photos, setPhotos] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    requestApi(endpoint, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setPhotos(data.photos); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [endpoint]);

  async function upload(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (!files.length) return;
    setBusy(true);
    setError('');
    const failures = [];
    try {
      for (const file of files) {
        if (file.size > 8 * 1024 * 1024 || !['image/jpeg', 'image/png'].includes(file.type)) {
          failures.push(file.name + ' must be a JPEG or PNG up to 8 MB.');
          continue;
        }
        try {
          const photo = await requestApi(endpoint, { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
          setPhotos((current) => [...current, photo]);
        } catch (failure) {
          failures.push(file.name + ' — ' + failure.message);
        }
      }
      setError(failures.join(' '));
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto(photo) {
    if (!window.confirm('Do you want to delete this image?')) return;
    setError('');
    setBusy(true);
    try {
      await requestApi(endpoint + '/' + photo.id, { method: 'DELETE' });
      setPhotos((current) => current.filter((item) => item.id !== photo.id));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-3 space-y-3">
    {photos?.length > 0 && <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {photos.map((photo, index) => <PhotoTile key={photo.id} path={endpoint + '/' + photo.id}
        number={index + 1} disabled={busy} onDelete={() => removePhoto(photo)} />)}
    </ul>}
    {photos?.length === 0 && <p className="text-sm text-slate-600">No collateral photos yet.</p>}
    <label className="block text-sm">Upload photos (JPEG or PNG)
      <input className="mt-1 block max-w-full" type="file" accept="image/jpeg,image/png" multiple disabled={busy || !photos} onChange={upload} />
    </label>
    {busy && <p role="status" className="text-sm">Saving photo changes…</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </div>;
}

export function CollateralGallery({ loanId }) {
  const [open, setOpen] = useState(false);
  return <details className="mt-3" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-medium text-emerald-800">Collateral photos</summary>
    {open && <CollateralPhoto loanId={loanId} />}
  </details>;
}
