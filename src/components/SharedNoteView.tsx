import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Eye, Lock, Maximize2, Minimize2, PenLine } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { NoteItem, ShareLink } from '../types';
import { DiagramEditor } from './DiagramEditor';
import { ConceptMark } from './KernoMark';
import { MarkdownEditor } from './MarkdownEditor';
import { SketchCanvas } from './SketchCanvas';

interface SharedNoteViewProps {
  token: string;
  onExit: () => void;
}

export const SharedNoteView: React.FC<SharedNoteViewProps> = ({ token, onExit }) => {
  const [share, setShare] = useState<ShareLink | null>(null);
  const [note, setNote] = useState<NoteItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [verifiedPasscode, setVerifiedPasscode] = useState<string | undefined>(undefined);

  // Login inline state for private share links
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // Preview mode by default
  const [isEditing, setIsEditing] = useState(false);
  const [isVisualFullScreen, setIsVisualFullScreen] = useState(false);
  const [saveBadge, setSaveBadge] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return () => cancelAnimationFrame(raf);
  }, [isVisualFullScreen]);

  const loadShare = async () => {
    setLoading(true);
    setError(null);
    setRequiresAuth(false);
    setRequiresPasscode(false);
    try {
      const res = await apiFetch<{ share: ShareLink; note: NoteItem }>(`/api/public/share/${token}`);
      setShare(res.share);
      setNote(res.note);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.data?.requiresAuth) setRequiresAuth(true);
        if (err.data?.requiresPasscode) setRequiresPasscode(true);
      } else {
        setError('Unable to load shared item');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShare();
  }, [token]);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ share: ShareLink; note: NoteItem }>(`/api/public/share/${token}/verify`, {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setVerifiedPasscode(passcode);
      setShare(res.share);
      setNote(res.note);
      setRequiresPasscode(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid passcode');
    }
  };

  const handleInlineLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      await loadShare();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed');
    }
  };

  const handleContentChange = (nextContent: string) => {
    if (!note || !share || share.permission !== 'edit') return;
    setNote({ ...note, content: nextContent });
    setSaveBadge('Saving…');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ note: NoteItem }>(`/api/public/share/${token}/note`, {
          method: 'PUT',
          body: JSON.stringify({
            title: note.title,
            content: nextContent,
            passcode: verifiedPasscode,
          }),
        });
        setNote(res.note);
        setSaveBadge('Saved');
        setTimeout(() => setSaveBadge(null), 2000);
      } catch {
        setSaveBadge('Save failed');
      }
    }, 700);
  };

  const isCanFullscreen = Boolean(note && (note.type === 'canvas' || note.type === 'diagram'));
  const isVisualFull = isCanFullscreen && isVisualFullScreen;

  return (
    <div className="h-[100dvh] safe-bottom flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header
        className={`${
          isVisualFull ? 'safe-shared-header-fs px-3 sm:px-4' : 'safe-shared-header px-4 sm:px-6 pb-3'
        } border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shrink-0`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ConceptMark className={`${isVisualFull ? 'w-5 h-5' : 'w-7 h-7'} shrink-0`} />
          <div className={`min-w-0 ${isVisualFull ? 'flex items-center gap-2' : ''}`}>
            <h1 className={`font-display ${isVisualFull ? 'text-sm' : 'text-sm sm:text-base'} font-bold truncate`}>
              {note ? note.title : 'Shared Document'}
            </h1>
            {share && (
              <p className={`text-[11px] text-slate-500 dark:text-slate-400 ${isVisualFull ? 'hidden sm:block' : ''}`}>
                {isVisualFull ? '· ' : ''}Shared {share.visibility} · {share.permission === 'edit' ? 'Editable' : 'Read only'}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {saveBadge && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              <Check className="w-3.5 h-3.5" />
              {saveBadge}
            </span>
          )}
          {note && share?.permission === 'edit' && (
            <button
              type="button"
              onClick={() => setIsEditing((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                isEditing
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {isEditing ? <Eye className="w-3.5 h-3.5" /> : <PenLine className="w-3.5 h-3.5" />}
              <span>{isEditing ? 'Preview' : 'Edit'}</span>
            </button>
          )}
          {isCanFullscreen && (
            <button
              type="button"
              onClick={() => setIsVisualFullScreen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              title={isVisualFull ? 'Exit full screen' : 'Open in full screen'}
              aria-label={isVisualFull ? 'Exit full screen' : 'Open in full screen'}
            >
              {isVisualFull ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{isVisualFull ? 'Exit' : 'Full screen'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Open Concept</span>
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0">
        {loading ? (
          <div className="h-full flex items-center justify-center text-sm text-slate-400">
            Loading shared content…
          </div>
        ) : requiresAuth ? (
          <div className="h-full flex items-center justify-center p-4">
            <form
              onSubmit={handleInlineLogin}
              className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center gap-2 text-blue-600">
                <Lock className="w-4 h-4" />
                <span className="text-xs font-semibold">Private Share Link</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{error}</p>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-blue-600 text-white text-sm font-medium py-2.5"
              >
                Sign In to View
              </button>
            </form>
          </div>
        ) : requiresPasscode ? (
          <div className="h-full flex items-center justify-center p-4">
            <form
              onSubmit={handlePasscodeSubmit}
              className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center gap-2 text-blue-600">
                <Lock className="w-4 h-4" />
                <span className="text-xs font-semibold">Passcode Required</span>
              </div>
              {error && <p className="text-xs text-red-600">{error}</p>}
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter link passcode"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-blue-600 text-white text-sm font-medium py-2.5"
              >
                Unlock Document
              </button>
            </form>
          </div>
        ) : !note ? (
          <div className="h-full flex items-center justify-center p-6 text-center">
            <div className="max-w-sm space-y-2">
              <h2 className="text-base font-semibold">Unable to access link</h2>
              <p className="text-xs text-slate-500">{error || 'This link may have expired or been removed.'}</p>
            </div>
          </div>
        ) : note.type === 'canvas' ? (
          <SketchCanvas
            key={note.id}
            content={note.content}
            isEditing={isEditing}
            darkMode={document.documentElement.classList.contains('dark')}
            onChangeContent={handleContentChange}
          />
        ) : note.type === 'diagram' ? (
          <DiagramEditor
            key={note.id}
            content={note.content}
            isEditing={isEditing}
            darkMode={document.documentElement.classList.contains('dark')}
            onChangeContent={handleContentChange}
            onRequestEdit={share?.permission === 'edit' ? () => setIsEditing(true) : undefined}
          />
        ) : (
          <MarkdownEditor
            note={note}
            allNotes={[note]}
            isEditing={isEditing}
            onChangeContent={handleContentChange}
            onNavigateNote={() => {}}
          />
        )}
      </main>
    </div>
  );
};
