import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Clock,
  FileText,
  FolderInput,
  FolderPlus,
  GitBranch,
  Hash,
  KeyRound,
  Layers,
  Link2,
  LogOut,
  Moon,
  PenTool,
  Plus,
  Shield,
  Sun,
  Trash2,
  Upload,
  UserCog,
  X,
} from 'lucide-react';
import { getUserInitials } from './ProfileModal';
import type { Category, Folder, ItemType, NoteItem, User, Workspace } from '../types';

const WS_COLORS = ['#2563EB', '#0D9488', '#D97706', '#DC2626', '#475569'];

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

interface MobileNotesViewProps {
  workspaceName: string;
  notes: NoteItem[];
  folders: Folder[];
  categories: Category[];
  activeNoteId: string | null;
  canEdit: boolean;
  onSelectNote: (noteId: string) => void;
  onCreateNote: () => void;
}

export const MobileNotesView: React.FC<MobileNotesViewProps> = ({
  workspaceName,
  notes,
  folders,
  categories,
  activeNoteId,
  canEdit,
  onSelectNote,
  onCreateNote,
}) => {
  const [sortBy, setSortBy] = useState<'updatedAt' | 'createdAt'>('updatedAt');

  const folderMap = useMemo(() => {
    const map = new Map<string, string>();
    folders.forEach((f) => map.set(f.id, f.name));
    return map;
  }, [folders]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const sortedNotes = useMemo(() => {
    return notes
      .filter((n) => n.type === 'note')
      .slice()
      .sort((a, b) => {
        const tA = new Date(a[sortBy]).getTime() || 0;
        const tB = new Date(b[sortBy]).getTime() || 0;
        return tB - tA;
      });
  }, [notes, sortBy]);

  return (
    <div className="w-full bg-white dark:bg-slate-950">
      <div className="px-4 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Notes
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {workspaceName || 'Workspace'} · {sortedNotes.length}{' '}
              {sortedNotes.length === 1 ? 'note' : 'notes'}
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setSortBy('updatedAt')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors min-h-[34px] ${
                sortBy === 'updatedAt'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Modified
            </button>
            <button
              type="button"
              onClick={() => setSortBy('createdAt')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors min-h-[34px] ${
                sortBy === 'createdAt'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Created
            </button>
          </div>
        </div>
      </div>

      {sortedNotes.length === 0 ? (
        <div className="px-6 py-16 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">No notes yet</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Notes in this workspace will appear here ordered by{' '}
              {sortBy === 'updatedAt' ? 'modified' : 'created'} date.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={onCreateNote}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 min-h-[44px] text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              <span>New Note</span>
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {sortedNotes.map((note) => {
            const isActive = note.id === activeNoteId;
            const folderName = note.folderId ? folderMap.get(note.folderId) : null;
            const category = note.categoryId ? categoryMap.get(note.categoryId) : null;
            const timestamp = sortBy === 'updatedAt' ? note.updatedAt : note.createdAt;
            const label = sortBy === 'updatedAt' ? 'Modified' : 'Created';
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => onSelectNote(note.id)}
                className={`w-full px-4 py-3.5 min-h-[64px] flex items-center gap-3 text-left transition-colors active:bg-slate-100 dark:active:bg-slate-800/70 ${
                  isActive ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'bg-white dark:bg-slate-950'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {note.title || 'Untitled Note'}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3 shrink-0" />
                      {label} {formatRelativeDate(timestamp)}
                    </span>
                    {folderName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[130px]">{folderName}</span>
                      </>
                    )}
                    {category && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: category.color }}
                          />
                          {category.name}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface MobileWorkspacesViewProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  folders: Folder[];
  notes: NoteItem[];
  canCreateWorkspace: boolean;
  canEdit: boolean;
  onSelectWorkspace: (id: string) => void;
  onCreateWorkspace: (name: string, color: string) => void;
  onDeleteWorkspace: (id: string) => void;
}

export const MobileWorkspacesView: React.FC<MobileWorkspacesViewProps> = ({
  workspaces,
  activeWorkspaceId,
  folders,
  notes,
  canCreateWorkspace,
  canEdit,
  onSelectWorkspace,
  onCreateWorkspace,
  onDeleteWorkspace,
}) => {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(WS_COLORS[0]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreateWorkspace(trimmed, color);
    setName('');
    setColor(WS_COLORS[0]);
    setShowCreateForm(false);
  };

  return (
    <div className="w-full bg-white dark:bg-slate-950">
      <div className="px-4 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Workspaces
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {workspaces.length} {workspaces.length === 1 ? 'workspace' : 'workspaces'}
          </p>
        </div>
        {canCreateWorkspace && (
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-3.5 min-h-[40px] text-xs font-semibold shrink-0"
          >
            {showCreateForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showCreateForm ? 'Cancel' : 'New'}</span>
          </button>
        )}
      </div>

      {showCreateForm && canCreateWorkspace && (
        <form
          onSubmit={handleSubmit}
          className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Workspace name"
            autoFocus
            required
            maxLength={60}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 min-h-[44px] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {WS_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    color === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 min-h-[40px] text-xs font-semibold"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {workspaces.length === 0 ? (
        <div className="px-6 py-16 text-center space-y-2">
          <Layers className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">No workspaces</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create a workspace to organize your notes, canvases, and diagrams.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspaceId;
            const folderCount = folders.filter((f) => f.workspaceId === ws.id).length;
            const itemCount = notes.filter((n) => n.workspaceId === ws.id).length;
            return (
              <div
                key={ws.id}
                onClick={() => onSelectWorkspace(ws.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectWorkspace(ws.id);
                  }
                }}
                className={`w-full px-4 py-3.5 min-h-[64px] flex items-center gap-3 text-left transition-colors active:bg-slate-100 dark:active:bg-slate-800/70 cursor-pointer ${
                  isActive ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'bg-white dark:bg-slate-950'
                }`}
              >
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white font-display font-bold text-sm"
                  style={{ backgroundColor: ws.color || '#2563EB' }}
                >
                  {(ws.name || 'W').slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {ws.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {folderCount} {folderCount === 1 ? 'folder' : 'folders'} · {itemCount}{' '}
                    {itemCount === 1 ? 'item' : 'items'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteWorkspace(ws.id);
                      }}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      aria-label={`Delete workspace ${ws.name}`}
                      title="Delete workspace"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  {isActive ? (
                    <span className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4" />
                    </span>
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface MobileProfileViewProps {
  user: User;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenChangeProfile: () => void;
  onOpenChangePassword: () => void;
  onOpenTags: () => void;
  onOpenLinks: () => void;
  onOpenMigrate: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export const MobileProfileView: React.FC<MobileProfileViewProps> = ({
  user,
  darkMode,
  onToggleDarkMode,
  onOpenChangeProfile,
  onOpenChangePassword,
  onOpenTags,
  onOpenLinks,
  onOpenMigrate,
  onOpenAdmin,
  onLogout,
}) => {
  const roleLabel = user.isLocalAdmin
    ? 'Local Admin'
    : user.role.charAt(0).toUpperCase() + user.role.slice(1);
  const joinedLabel = new Date(user.createdAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="w-full bg-white dark:bg-slate-950">
      {/* Profile Info */}
      <div className="px-4 py-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-blue-600 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
          {getUserInitials(user.displayName, user.username)}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
            {user.displayName}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
            @{user.username} · {roleLabel}
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums">
            Joined {joinedLabel}
          </p>
        </div>
      </div>

      {/* Account section */}
      <div className="px-4 pt-5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
        Account
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-y border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={onOpenChangeProfile}
          className="w-full px-4 min-h-[54px] flex items-center justify-between gap-3 text-left active:bg-slate-100 dark:active:bg-slate-800/70"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            <UserCog className="w-5 h-5 text-slate-400 shrink-0" />
            Change Profile
          </span>
          <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenChangePassword}
          className="w-full px-4 min-h-[54px] flex items-center justify-between gap-3 text-left active:bg-slate-100 dark:active:bg-slate-800/70"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            <KeyRound className="w-5 h-5 text-slate-400 shrink-0" />
            Change Password
          </span>
          <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
        </button>
      </div>

      {/* Workspace tools */}
      <div className="px-4 pt-5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
        Workspace
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-y border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={onOpenTags}
          className="w-full px-4 min-h-[54px] flex items-center justify-between gap-3 text-left active:bg-slate-100 dark:active:bg-slate-800/70"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            <Hash className="w-5 h-5 text-slate-400 shrink-0" />
            Tags &amp; Categories
          </span>
          <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenLinks}
          className="w-full px-4 min-h-[54px] flex items-center justify-between gap-3 text-left active:bg-slate-100 dark:active:bg-slate-800/70"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            <Link2 className="w-5 h-5 text-slate-400 shrink-0" />
            Links
          </span>
          <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenMigrate}
          className="w-full px-4 min-h-[54px] flex items-center justify-between gap-3 text-left active:bg-slate-100 dark:active:bg-slate-800/70"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            <FolderInput className="w-5 h-5 text-slate-400 shrink-0" />
            Migrate from Notion / OneNote
          </span>
          <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
        </button>

        {user.isLocalAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="w-full px-4 min-h-[54px] flex items-center justify-between gap-3 text-left active:bg-slate-100 dark:active:bg-slate-800/70"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-blue-600 dark:text-blue-400">
              <Shield className="w-5 h-5 shrink-0" />
              Admin
            </span>
            <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleDarkMode}
          role="switch"
          aria-checked={darkMode}
          className="w-full px-4 min-h-[54px] flex items-center justify-between gap-3 text-left active:bg-slate-100 dark:active:bg-slate-800/70"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            {darkMode ? (
              <Sun className="w-5 h-5 text-amber-500 shrink-0" />
            ) : (
              <Moon className="w-5 h-5 text-slate-400 shrink-0" />
            )}
            Dark Mode
          </span>
          <span
            className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
              darkMode ? 'bg-blue-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
          </span>
        </button>
      </div>

      {/* Sign out */}
      <div className="mt-6 border-y border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={onLogout}
          className="w-full px-4 min-h-[54px] flex items-center gap-3 text-left text-sm font-medium text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-950/40"
        >
          <LogOut className="w-5 h-5 shrink-0" />
          Log out
        </button>
      </div>
    </div>
  );
};

interface MobileCreateSheetProps {
  open: boolean;
  canEdit: boolean;
  onClose: () => void;
  onCreateItem: (type: ItemType) => void;
  onCreateFolder: (name: string) => void;
  onOpenImport: () => void;
}

export const MobileCreateSheet: React.FC<MobileCreateSheetProps> = ({
  open,
  canEdit,
  onClose,
  onCreateItem,
  onCreateFolder,
  onOpenImport,
}) => {
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderName, setFolderName] = useState('');

  if (!open) return null;

  const handleClose = () => {
    setCreatingFolder(false);
    setFolderName('');
    onClose();
  };

  const handleFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderName.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed);
    setFolderName('');
    setCreatingFolder(false);
    onClose();
  };

  return (
    <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={handleClose}
      />
      <div className="relative z-10 w-full rounded-t-2xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl pb-6 pt-2">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />
        <div className="px-4 pb-2 flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Create New
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close create menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!canEdit ? (
          <p className="px-4 py-6 text-sm text-slate-500 dark:text-slate-400">
            Your account has view-only access in this workspace.
          </p>
        ) : creatingFolder ? (
          <form onSubmit={handleFolderSubmit} className="px-4 py-3 space-y-3">
            <label
              htmlFor="mobile-new-folder-name"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Folder name
            </label>
            <input
              id="mobile-new-folder-name"
              type="text"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="e.g. Meeting Notes"
              autoFocus
              required
              maxLength={64}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 min-h-[46px] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCreatingFolder(false);
                  setFolderName('');
                }}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 min-h-[46px] text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-blue-600 hover:bg-blue-700 min-h-[46px] text-sm font-semibold text-white"
              >
                Create Folder
              </button>
            </div>
          </form>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <button
              type="button"
              onClick={() => {
                onClose();
                onCreateItem('note');
              }}
              className="w-full px-4 min-h-[56px] flex items-center gap-3.5 text-left active:bg-slate-100 dark:active:bg-slate-800"
            >
              <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">New Note</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Markdown note with backlinks
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onCreateItem('canvas');
              }}
              className="w-full px-4 min-h-[56px] flex items-center gap-3.5 text-left active:bg-slate-100 dark:active:bg-slate-800"
            >
              <span className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <PenTool className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">New Canvas</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Freehand sketch board</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onCreateItem('diagram');
              }}
              className="w-full px-4 min-h-[56px] flex items-center gap-3.5 text-left active:bg-slate-100 dark:active:bg-slate-800"
            >
              <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <GitBranch className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">New Diagram</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Flowcharts and architecture
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setCreatingFolder(true)}
              className="w-full px-4 min-h-[56px] flex items-center gap-3.5 text-left active:bg-slate-100 dark:active:bg-slate-800"
            >
              <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                <FolderPlus className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">New Folder</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Organize items in your workspace
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenImport();
              }}
              className="w-full px-4 min-h-[56px] flex items-center gap-3.5 text-left active:bg-slate-100 dark:active:bg-slate-800"
            >
              <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Import File</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Markdown, JSON, or diagram file
                </p>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
