'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { initials, safeUrl } from '@/lib/format';

export function Avatar({ name, src, lg = false }: { name: string; src?: string | null; lg?: boolean }) {
  const url = safeUrl(src);
  const className = 'avatar' + (lg ? ' lg' : '');
  return url ? <img className={className} src={url} alt="" /> : <span className={className} aria-hidden>{initials(name)}</span>;
}

export function AvatarEditor({ onUpdated }: { onUpdated?: () => void | Promise<void> }) {
  const { user, reload } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function selectFile(next: File | null) {
    setError(''); setMessage('');
    if (next && (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type) || next.size > 5 * 1024 * 1024)) {
      setFile(null); setError('Choose a JPEG, PNG or WebP image up to 5 MB.'); return;
    }
    setFile(next);
  }
  async function save(remove = false) {
    setBusy(true); setError(''); setMessage('');
    try {
      if (remove) await api('/users/me/avatar', { method: 'DELETE' });
      else {
        if (!file) return;
        const form = new FormData(); form.append('file', file);
        await api('/users/me/avatar', { method: 'POST', form });
      }
      setFile(null);
      await reload();
      await onUpdated?.();
      setMessage(remove ? 'Profile photo removed.' : 'Profile photo updated.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update your profile photo.'); }
    finally { setBusy(false); }
  }
  const name = user ? user.firstName + ' ' + user.lastName : 'Profile';
  return <div className="avatar-editor">
    <div className="person">{preview ? <img className="avatar lg" src={preview} alt="Selected photo preview" /> : <Avatar name={name} src={user?.avatarUrl} lg />}<span className="muted">JPEG, PNG or WebP Â· up to 5 MB</span></div>
    <label>Choose a photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
      onChange={(e) => { selectFile(e.target.files?.[0] || null); e.target.value = ''; }} /></label>
    <div className="avatar-actions">
      <button type="button" className="btn btn-primary" disabled={!file || busy} onClick={() => void save()}>{busy ? 'Updatingâ€¦' : 'Upload photo'}</button>
      {user?.avatarUrl && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void save(true)}>Remove photo</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
  </div>;
}
