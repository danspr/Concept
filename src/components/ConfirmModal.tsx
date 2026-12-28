import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRightLeft, FileText, FolderInput, GitBranch, PenTool, Trash2, X } from 'lucide-react';
import type { Folder, ItemType, NoteItem, Workspace } from '../types';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 space-y-3">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <h2
                id="confirm-dialog-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-white"
              >
                {title}
              </h2>
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {description}
              </div>
            </div>
          </div>
        </div>
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold min-h-[38px]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export type WorkspaceDeletePayload = {
  workspaceId: string;
  migrateMode: 'none' | 'all' | 'selected';
  targetWorkspaceId?: string;
  noteIds?: string[];
};

interface DeleteWorkspaceModalProps {
  workspace: Workspace | null;
  workspaces: Workspace[];
  notes: NoteItem[];
  onConfirm: (payload: WorkspaceDeletePayload) => void;
  onCancel: () => void;
}

export const DeleteWorkspaceModal: React.FC<DeleteWorkspaceModalProps> = ({
  workspace,
  workspaces,
  notes,
  onConfirm,
  onCancel,
}) => {
  const otherWorkspaces = useMemo(
    () => (workspace ? workspaces.filter((w) => w.id !== workspace.id) : []),
    [workspaces, workspace]
  );
  const wsNotes = useMemo(
    () =>
      workspace
        ? notes
            .filter((n) => n.workspaceId === workspace.id)
            .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }))
        : [],
    [notes, workspace]
  );

  const [migrateMode, setMigrateMode] = useState<'none' | 'all' | 'selected'>('all');
  const [targetWorkspaceId, setTargetWorkspaceId] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!workspace) return;
    setTargetWorkspaceId(otherWorkspaces[0]?.id || '');
    setMigrateMode(wsNotes.length > 0 && otherWorkspaces.length > 0 ? 'all' : 'none');
    setSelectedIds(new Set(wsNotes.map((n) => n.id)));
  }, [workspace?.id, otherWorkspaces.length, wsNotes.length]);

  useEffect(() => {
    if (!workspace) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workspace, onCancel]);

  if (!workspace) return null;

  const isLastWorkspace = otherWorkspaces.length === 0;
  const hasNotes = wsNotes.length > 0;
  const needsTarget = !isLastWorkspace && hasNotes && migrateMode !== 'none';
  const canConfirm =
    !isLastWorkspace &&
    (!needsTarget || Boolean(targetWorkspaceId)) &&
    (migrateMode !== 'selected' || selectedIds.size > 0);

  const toggleNote = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderTypeIcon = (type: ItemType) => {
    if (type === 'canvas') return <PenTool className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />;
    if (type === 'diagram') return <GitBranch className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
    return <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-ws-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="delete-ws-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-white truncate"
              >
                Delete Workspace &ldquo;{workspace.name}&rdquo;
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {wsNotes.length} {wsNotes.length === 1 ? 'item' : 'items'} in this workspace
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {isLastWorkspace ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
              You cannot delete your last remaining workspace. Create another workspace first if you want to remove this one.
            </div>
          ) : !hasNotes ? (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This workspace has no notes, canvases, or diagrams. Its folders, categories, and tags will be permanently deleted.
            </p>
          ) : (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                This workspace still contains <strong>{wsNotes.length}</strong>{' '}
                {wsNotes.length === 1 ? 'item' : 'items'}. Choose whether to migrate them before deleting:
              </p>

              <div className="space-y-2">
                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    migrateMode === 'all'
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="ws-migrate-mode"
                    checked={migrateMode === 'all'}
                    onChange={() => setMigrateMode('all')}
                    className="mt-0.5 accent-blue-600"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Migrate all items ({wsNotes.length})
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Moves all notes, canvases, diagrams, and folders to the selected workspace.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    migrateMode === 'selected'
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="ws-migrate-mode"
                    checked={migrateMode === 'selected'}
                    onChange={() => setMigrateMode('selected')}
                    className="mt-0.5 accent-blue-600"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Migrate selected items ({selectedIds.size})
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Chosen items move to the root of the destination workspace. Unselected items are deleted.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    migrateMode === 'none'
                      ? 'border-red-500 bg-red-50/70 dark:bg-red-950/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="ws-migrate-mode"
                    checked={migrateMode === 'none'}
                    onChange={() => setMigrateMode('none')}
                    className="mt-0.5 accent-red-600"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                      Delete workspace and all items
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Permanently deletes all {wsNotes.length} {wsNotes.length === 1 ? 'item' : 'items'} and folders.
                    </p>
                  </div>
                </label>
              </div>

              {needsTarget && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="ws-migrate-target"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Destination workspace</span>
                  </label>
                  <select
                    id="ws-migrate-target"
                    value={targetWorkspaceId}
                    onChange={(e) => setTargetWorkspaceId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[40px]"
                  >
                    {otherWorkspaces.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {migrateMode === 'selected' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Select items to migrate
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedIds(new Set(wsNotes.map((n) => n.id)))}
                        className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedIds(new Set())}
                        className="text-slate-500 hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                    {wsNotes.map((n) => {
                      const checked = selectedIds.has(n.id);
                      return (
                        <label
                          key={n.id}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleNote(n.id)}
                            className="accent-blue-600 shrink-0"
                          />
                          {renderTypeIcon(n.type)}
                          <span className="truncate text-slate-800 dark:text-slate-200 flex-1">
                            {n.title}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {selectedIds.size === 0 && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      Select at least one item, or choose &ldquo;Delete workspace and all items&rdquo;.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() =>
              onConfirm({
                workspaceId: workspace.id,
                migrateMode: hasNotes && !isLastWorkspace ? migrateMode : 'none',
                targetWorkspaceId: needsTarget ? targetWorkspaceId : undefined,
                noteIds: migrateMode === 'selected' ? Array.from(selectedIds) : undefined,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold min-h-[38px] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>
              {migrateMode === 'all' && hasNotes
                ? 'Migrate & Delete'
                : migrateMode === 'selected' && hasNotes
                ? `Migrate ${selectedIds.size} & Delete`
                : 'Delete Workspace'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export type FolderDeleteOptions = {
  fileAction: 'move' | 'delete';
  targetFolderId: string | null;
};

interface DeleteFolderModalProps {
  open: boolean;
  folderIds: string[];
  extraNoteIds?: string[];
  folders: Folder[];
  notes: NoteItem[];
  busy?: boolean;
  onConfirm: (options: FolderDeleteOptions) => void;
  onCancel: () => void;
}

export const DeleteFolderModal: React.FC<DeleteFolderModalProps> = ({
  open,
  folderIds,
  extraNoteIds = [],
  folders,
  notes,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  const [fileAction, setFileAction] = useState<'move' | 'delete'>('move');
  const [targetFolderId, setTargetFolderId] = useState<string>('__root__');

  const analysis = useMemo(() => {
    const rootSet = new Set(folderIds);
    const subtreeSet = new Set<string>(folderIds);
    const queue = [...folderIds];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const f of folders) {
        if (f.parentId === cur && !subtreeSet.has(f.id)) {
          subtreeSet.add(f.id);
          queue.push(f.id);
        }
      }
    }

    const extraNoteSet = new Set(extraNoteIds);
    const targetFolders = folders.filter((f) => rootSet.has(f.id));
    const subfolderCount = Math.max(0, subtreeSet.size - rootSet.size);
    const containedNotes = notes.filter(
      (n) => n.folderId !== null && subtreeSet.has(n.folderId) && !extraNoteSet.has(n.id)
    );
    const destinationFolders = folders
      .filter((f) => !subtreeSet.has(f.id))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    return { targetFolders, subfolderCount, containedNotes, destinationFolders };
  }, [folderIds, extraNoteIds, folders, notes]);

  useEffect(() => {
    if (!open) return;
    setFileAction('move');
    setTargetFolderId('__root__');
  }, [open, folderIds]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open || folderIds.length === 0) return null;

  const isSingle = folderIds.length === 1 && extraNoteIds.length === 0;
  const singleName = analysis.targetFolders[0]?.name || 'folder';
  const fileCount = analysis.containedNotes.length;
  const hasFiles = fileCount > 0;
  const subfolderCount = analysis.subfolderCount;
  const extraCount = extraNoteIds.length;

  const title = isSingle
    ? `Delete folder "${singleName}"?`
    : extraCount > 0
    ? `Delete ${folderIds.length} ${folderIds.length === 1 ? 'folder' : 'folders'} and ${extraCount} ${extraCount === 1 ? 'item' : 'items'}?`
    : `Delete ${folderIds.length} folders?`;

  const confirmLabel = busy
    ? 'Deleting…'
    : hasFiles
    ? fileAction === 'move'
      ? 'Move & Delete'
      : `Delete All (${fileCount})`
    : isSingle
    ? 'Delete Folder'
    : 'Delete Selected';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-folder-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="delete-folder-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-white truncate"
              >
                {title}
              </h2>
              {(hasFiles || subfolderCount > 0) && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {[
                    hasFiles ? `${fileCount} ${fileCount === 1 ? 'file' : 'files'} inside` : null,
                    subfolderCount > 0
                      ? `${subfolderCount} ${subfolderCount === 1 ? 'subfolder' : 'subfolders'}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!hasFiles ? (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {subfolderCount > 0 ? (
                <>
                  The selected {folderIds.length === 1 ? 'folder' : 'folders'} and{' '}
                  <strong>
                    {subfolderCount} {subfolderCount === 1 ? 'subfolder' : 'subfolders'}
                  </strong>{' '}
                  will be permanently deleted.
                </>
              ) : (
                <>
                  Are you sure you want to permanently delete the selected{' '}
                  {folderIds.length === 1 ? 'folder' : 'folders'}
                  {extraCount > 0
                    ? ` and ${extraCount} selected ${extraCount === 1 ? 'item' : 'items'}`
                    : ''}
                  ? This action cannot be undone.
                </>
              )}
            </p>
          ) : (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {folderIds.length === 1 ? (
                  <>
                    <strong>{singleName}</strong>
                    {subfolderCount > 0 ? ' (including its subfolders)' : ''} contains{' '}
                    <strong>
                      {fileCount} {fileCount === 1 ? 'file' : 'files'}
                    </strong>
                    . Choose what to do with {fileCount === 1 ? 'it' : 'them'}:
                  </>
                ) : (
                  <>
                    The selected folders{subfolderCount > 0 ? ' (including subfolders)' : ''} contain{' '}
                    <strong>
                      {fileCount} {fileCount === 1 ? 'file' : 'files'}
                    </strong>
                    . Choose what to do with {fileCount === 1 ? 'it' : 'them'}:
                  </>
                )}
              </p>

              <div className="space-y-2">
                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    fileAction === 'move'
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="folder-delete-file-action"
                    checked={fileAction === 'move'}
                    onChange={() => setFileAction('move')}
                    className="mt-0.5 accent-blue-600"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Move files to another folder ({fileCount})
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Keeps all {fileCount === 1 ? 'file' : 'files'} safe in the destination you pick below.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    fileAction === 'delete'
                      ? 'border-red-500 bg-red-50/70 dark:bg-red-950/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="folder-delete-file-action"
                    checked={fileAction === 'delete'}
                    onChange={() => setFileAction('delete')}
                    className="mt-0.5 accent-red-600"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                      Delete all files inside ({fileCount})
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Permanently removes all {fileCount === 1 ? 'file' : 'files'} inside
                      {subfolderCount > 0 ? ' these folders and subfolders' : ' this folder'}.
                    </p>
                  </div>
                </label>
              </div>

              {fileAction === 'move' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="folder-delete-dest"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <FolderInput className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Destination folder</span>
                  </label>
                  <select
                    id="folder-delete-dest"
                    value={targetFolderId}
                    onChange={(e) => setTargetFolderId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[40px]"
                  >
                    <option value="__root__">Workspace Root</option>
                    {analysis.destinationFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {extraCount > 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  The {extraCount} separately selected {extraCount === 1 ? 'item' : 'items'} will also be permanently deleted.
                </p>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px] disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              onConfirm({
                fileAction: hasFiles ? fileAction : 'move',
                targetFolderId: hasFiles && fileAction === 'move' && targetFolderId !== '__root__' ? targetFolderId : null,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold min-h-[38px] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
