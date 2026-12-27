import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Lock,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { ConfirmDialog } from './ConfirmModal';
import type { NoteItem, ShareLink } from '../types';

interface ShareModalProps {
  note: NoteItem | null; // null opens global Share Links Manager across all notes
  canSharePublic: boolean;
  onClose: () => void;
  embedded?: boolean;
}

export const ShareModal: React.FC<ShareModalProps> = ({ note, canSharePublic, onClose, embedded = false }) => {
  const [shares, setShares] = useState<ShareLink[]>([]);
  const [directory, setDirectory] = useState<Array<{ username: string; displayName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create form state
  const [visibility, setVisibility] = useState<'public' | 'private'>(canSharePublic ? 'public' : 'private');
  const [permission, setPermission] = useState<'view' | 'edit'>('view');
  const [allowedInput, setAllowedInput] = useState('');
  const [passcode, setPasscode] = useState('');
  const [expiryPreset, setExpiryPreset] = useState<'never' | '1d' | '7d' | '30d' | 'custom'>('7d');
  const [customExpiry, setCustomExpiry] = useState('');
  const [editingShare, setEditingShare] = useState<ShareLink | null>(null);
  const [pendingDeleteShare, setPendingDeleteShare] = useState<ShareLink | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, dRes] = await Promise.all([
        apiFetch<{ shares: ShareLink[] }>('/api/shares'),
        apiFetch<{ users: Array<{ username: string; displayName: string }> }>('/api/users/directory'),
      ]);
      setShares(note ? sRes.shares.filter((s) => s.noteId === note.id) : sRes.shares);
      setDirectory(dRes.users);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load share links');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [note?.id]);

  const computeExpiresAt = (): string | null => {
    if (expiryPreset === 'never') return null;
    if (expiryPreset === 'custom') return customExpiry ? new Date(customExpiry).toISOString() : null;
    const days = expiryPreset === '1d' ? 1 : expiryPreset === '7d' ? 7 : 30;
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note) return;
    setError(null);
    try {
      const allowedUsernames = allowedInput
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const res = await apiFetch<{ share: ShareLink }>('/api/shares', {
        method: 'POST',
        body: JSON.stringify({
          noteId: note.id,
          visibility,
          permission,
          allowedUsernames,
          passcode: passcode.trim() || undefined,
          expiresAt: computeExpiresAt(),
        }),
      });
      setShares((prev) => [res.share, ...prev]);
      setPasscode('');
      setAllowedInput('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create share link');
    }
  };

  const handleUpdateShare = async (id: string, patch: Record<string, unknown>) => {
    setError(null);
    try {
      const res = await apiFetch<{ share: ShareLink }>(`/api/shares/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setShares((prev) => prev.map((s) => (s.id === id ? res.share : s)));
      if (editingShare?.id === id) setEditingShare(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update share link');
    }
  };

  const handleDeleteShare = async (id: string) => {
    try {
      await apiFetch(`/api/shares/${id}`, { method: 'DELETE' });
      setShares((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete share link');
    }
  };

  const shareUrlFor = (token: string) => `${window.location.origin}/?share=${token}`;

  const copyLink = async (link: ShareLink) => {
    await navigator.clipboard.writeText(shareUrlFor(link.token));
    setCopiedId(link.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const header = (
    <div
      className={
        embedded
          ? 'px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 bg-white dark:bg-slate-950'
          : 'px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4'
      }
    >
      {embedded && (
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 w-10 h-10 text-slate-700 dark:text-slate-200 shrink-0"
          aria-label="Back to Profile"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h2
          className={`font-display font-bold text-slate-900 dark:text-white truncate ${
            embedded ? 'text-base' : 'text-lg'
          }`}
        >
          {note ? `Share "${note.title}"` : 'Shared Links'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
          Create public or private links, set expiration dates, or revoke access.
        </p>
      </div>
      {!embedded && (
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>
      )}
    </div>
  );

  const innerContent = (
    <>
      {header}
      <div className={embedded ? 'p-4 space-y-6 pb-8' : 'flex-1 overflow-y-auto p-6 space-y-6'}>
          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {note && (
            <form
              onSubmit={handleCreate}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Visibility
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={!canSharePublic}
                      onClick={() => setVisibility('public')}
                      className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                        visibility === 'public'
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      } disabled:opacity-40`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Public</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibility('private')}
                      className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                        visibility === 'private'
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Private</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Access Permission
                  </label>
                  <select
                    value={permission}
                    onChange={(e) => setPermission(e.target.value as 'view' | 'edit')}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="view">View only (Preview mode)</option>
                    <option value="edit">Can edit (Syncs back to note)</option>
                  </select>
                </div>
              </div>

              {visibility === 'private' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Allowed Usernames (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={allowedInput}
                      onChange={(e) => setAllowedInput(e.target.value)}
                      placeholder={directory.map((u) => u.username).slice(0, 3).join(', ') || 'alice, bob'}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Optional Passcode
                    </label>
                    <input
                      type="password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="Leave empty for account-only"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Expiration
                  </label>
                  <select
                    value={expiryPreset}
                    onChange={(e) => setExpiryPreset(e.target.value as typeof expiryPreset)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="never">Never expires</option>
                    <option value="1d">Expires in 24 hours</option>
                    <option value="7d">Expires in 7 days</option>
                    <option value="30d">Expires in 30 days</option>
                    <option value="custom">Custom date &amp; time</option>
                  </select>
                </div>
                {expiryPreset === 'custom' ? (
                  <input
                    type="datetime-local"
                    value={customExpiry}
                    onChange={(e) => setCustomExpiry(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                ) : (
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs py-2.5 px-4 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Share Link</span>
                  </button>
                )}
              </div>

              {expiryPreset === 'custom' && (
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs py-2.5 px-4 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Share Link</span>
                </button>
              )}
            </form>
          )}

          {/* Existing Share Links List */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Active &amp; Past Links ({shares.length})
            </h3>
            {loading ? (
              <p className="text-xs text-slate-400">Loading links…</p>
            ) : shares.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                No share links created yet.
              </p>
            ) : (
              shares.map((link) => {
                const isExpired = link.expiresAt ? new Date(link.expiresAt).getTime() <= Date.now() : false;
                return (
                  <div
                    key={link.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        {!note && (
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {link.noteTitle}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                            {link.visibility === 'public' ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            {link.visibility === 'public' ? 'Public' : 'Private'}
                          </span>
                          <span>·</span>
                          <span>{link.permission === 'edit' ? 'Can Edit' : 'View Only'}</span>
                          <span>·</span>
                          <span className="tabular-nums">{link.viewCount} views</span>
                          <span>·</span>
                          <span className={isExpired || !link.isActive ? 'text-red-600 dark:text-red-400 font-medium' : ''}>
                            {!link.isActive
                              ? 'Paused'
                              : isExpired
                              ? 'Expired'
                              : link.expiresAt
                              ? `Expires ${new Date(link.expiresAt).toLocaleString()}`
                              : 'No expiration'}
                          </span>
                        </div>
                        {link.visibility === 'private' && link.allowedUsernames.length > 0 && (
                          <div className="text-xs text-slate-500 mt-1">
                            Allowed users: {link.allowedUsernames.join(', ')}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyLink(link)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {copiedId === link.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedId === link.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        <a
                          href={`/?share=${link.token}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Open shared link"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleUpdateShare(link.id, { isActive: !link.isActive })}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title={link.isActive ? 'Pause link' : 'Activate link'}
                        >
                          {link.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteShare(link)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          title="Delete link"
                          aria-label="Delete share link"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Quick Edit Expiration / Permission */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={link.permission}
                        onChange={(e) => handleUpdateShare(link.id, { permission: e.target.value })}
                        className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                      >
                        <option value="view">View only</option>
                        <option value="edit">Can edit</option>
                      </select>
                      <input
                        type="datetime-local"
                        value={link.expiresAt ? new Date(link.expiresAt).toISOString().slice(0, 16) : ''}
                        onChange={(e) =>
                          handleUpdateShare(link.id, {
                            expiresAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                          })
                        }
                        className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                      />
                      {link.expiresAt && (
                        <button
                          type="button"
                          onClick={() => handleUpdateShare(link.id, { expiresAt: null })}
                          className="text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Clear expiration
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
      </div>
    </>
  );

  const confirmModal = (
    <ConfirmDialog
      open={Boolean(pendingDeleteShare)}
      title="Delete share link?"
      description={
        <>
          Are you sure you want to delete this{' '}
          <strong>{pendingDeleteShare?.visibility}</strong> share link
          {pendingDeleteShare?.noteTitle ? (
            <>
              {' '}for <strong>{pendingDeleteShare.noteTitle}</strong>
            </>
          ) : null}
          ? Anyone with this URL will lose access immediately.
        </>
      }
      confirmLabel="Delete Link"
      onCancel={() => setPendingDeleteShare(null)}
      onConfirm={() => {
        if (!pendingDeleteShare) return;
        void handleDeleteShare(pendingDeleteShare.id);
        setPendingDeleteShare(null);
      }}
    />
  );

  if (embedded) {
    return (
      <div className="bg-white dark:bg-slate-950 min-h-full">
        {innerContent}
        {confirmModal}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {innerContent}
      </div>
      {confirmModal}
    </div>
  );
};
