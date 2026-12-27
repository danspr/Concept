import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Edit3,
  FileText,
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Layers,
  MoreHorizontal,
  MoveRight,
  PenTool,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmModal';
import type { Category, Folder, ItemType, NoteItem, Workspace } from '../types';

interface SidebarTreeProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  folders: Folder[];
  notes: NoteItem[];
  categories: Category[];
  activeNoteId: string | null;
  canEdit: boolean;
  canCreateWorkspace: boolean;
  onSelectWorkspace: (id: string) => void;
  onCreateWorkspace: (name: string, color: string) => void;
  onDeleteWorkspace?: (id: string) => void;
  onSelectNote: (id: string) => void;
  onCreateFolder: (parentId: string | null, name: string) => void;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onMoveFolder: (folderId: string, newParentId: string | null) => void;
  onCreateNote: (type: ItemType, folderId: string | null) => void;
  onRenameNote: (noteId: string, title: string) => void;
  onMoveNote: (noteId: string, folderId: string | null) => void;
  onDeleteNote: (noteId: string) => void;
  onOpenImport?: () => void;
  embedded?: boolean;
  hideWorkspaceBar?: boolean;
}

const WS_COLORS = ['#2563EB', '#0D9488', '#D97706', '#DC2626', '#475569'];

export const SidebarTree: React.FC<SidebarTreeProps> = ({
  workspaces,
  activeWorkspaceId,
  folders,
  notes,
  categories,
  activeNoteId,
  canEdit,
  canCreateWorkspace,
  onSelectWorkspace,
  onCreateWorkspace,
  onDeleteWorkspace,
  onSelectNote,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveFolder,
  onCreateNote,
  onRenameNote,
  onMoveNote,
  onDeleteNote,
  onOpenImport,
  embedded = false,
  hideWorkspaceBar = false,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ItemType>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);

  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // Unified "+ Create" menu beside workspace selector
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const createMenuRef = useRef<HTMLDivElement | null>(null);

  const [creatingWs, setCreatingWs] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsColor, setNewWsColor] = useState(WS_COLORS[0]);

  const [creatingFolderParent, setCreatingFolderParent] = useState<string | null | undefined>(undefined);
  const [newFolderName, setNewFolderName] = useState('');

  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renamingNoteId, setRenamingNoteId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [movingNoteId, setMovingNoteId] = useState<string | null>(null);

  // Single three-dot context menu state: 'folder:<id>' | 'note:<id>' | null
  const [openItemMenu, setOpenItemMenu] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'note'; id: string; title: string; type: ItemType }
    | { kind: 'folder'; id: string; name: string }
    | null
  >(null);

  // Close menus on outside click
  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      if (createMenuRef.current && !createMenuRef.current.contains(e.target as Node)) {
        setShowCreateMenu(false);
      }
      const target = e.target as HTMLElement;
      if (!target.closest('[data-item-menu]')) {
        setOpenItemMenu(null);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, []);

  const wsFolders = useMemo(
    () =>
      folders
        .filter((f) => f.workspaceId === activeWorkspaceId)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })),
    [folders, activeWorkspaceId]
  );

  const wsNotes = useMemo(
    () =>
      notes
        .filter((n) => n.workspaceId === activeWorkspaceId)
        .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' })),
    [notes, activeWorkspaceId]
  );

  const wsCategories = useMemo(
    () => categories.filter((c) => c.workspaceId === activeWorkspaceId),
    [categories, activeWorkspaceId]
  );

  const allUsedTags = useMemo(() => {
    const s = new Set<string>();
    for (const n of wsNotes) {
      for (const t of n.tags) s.add(t);
    }
    return Array.from(s).sort();
  }, [wsNotes]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return wsNotes
      .filter((n) => {
        if (typeFilter !== 'all' && n.type !== typeFilter) return false;
        if (tagFilter !== 'all' && !n.tags.includes(tagFilter)) return false;
        if (catFilter !== 'all' && n.categoryId !== catFilter) return false;
        if (q) {
          const hay = `${n.title} ${n.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }));
  }, [wsNotes, search, typeFilter, tagFilter, catFilter]);

  const hasActiveFilters = typeFilter !== 'all' || tagFilter !== 'all' || catFilter !== 'all';
  const isFiltering = Boolean(search.trim()) || hasActiveFilters;

  const toggleFolder = (id: string) => {
    setExpandedFolders((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const handleDragStartNote = (e: React.DragEvent, noteId: string) => {
    e.dataTransfer.setData('application/kerno-item', JSON.stringify({ kind: 'note', id: noteId }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragStartFolder = (e: React.DragEvent, folderId: string) => {
    e.dataTransfer.setData('application/kerno-item', JSON.stringify({ kind: 'folder', id: folderId }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnTarget = (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverTarget(null);
    if (!canEdit) return;
    const raw = e.dataTransfer.getData('application/kerno-item');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { kind: 'note' | 'folder'; id: string };
      if (parsed.kind === 'note') {
        onMoveNote(parsed.id, targetFolderId);
      } else if (parsed.kind === 'folder' && parsed.id !== targetFolderId) {
        onMoveFolder(parsed.id, targetFolderId);
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  const renderTypeIcon = (type: ItemType) => {
    if (type === 'canvas') return <PenTool className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />;
    if (type === 'diagram') return <GitBranch className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />;
    return <FileText className="w-3 h-3 text-slate-400 shrink-0" />;
  };

  const renderNoteRow = (note: NoteItem, depth: number) => {
    const isActive = note.id === activeNoteId;
    const menuKey = `note:${note.id}`;
    const isMenuOpen = openItemMenu === menuKey;

    return (
      <div
        key={note.id}
        draggable={canEdit}
        onDragStart={(e) => handleDragStartNote(e, note.id)}
        style={{ paddingLeft: `${depth * 12 + (embedded ? 8 : 8)}px` }}
        className={`group relative flex items-center justify-between gap-1 pr-1 rounded-md transition-colors cursor-pointer ${
          embedded ? 'py-1 text-xs min-h-[34px]' : 'py-1 text-xs min-h-[28px]'
        } ${
          isActive
            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
        }`}
        onClick={() => {
          if (renamingNoteId !== note.id) onSelectNote(note.id);
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {renderTypeIcon(note.type)}
          {renamingNoteId === note.id ? (
            <input
              autoFocus
              value={renameText}
              onChange={(e) => setRenameText(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onBlur={() => {
                if (renameText.trim()) onRenameNote(note.id, renameText.trim());
                setRenamingNoteId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (renameText.trim()) onRenameNote(note.id, renameText.trim());
                  setRenamingNoteId(null);
                } else if (e.key === 'Escape') {
                  setRenamingNoteId(null);
                }
              }}
              className="w-full bg-white dark:bg-slate-900 border border-blue-500 rounded px-1.5 py-0.5 text-xs"
            />
          ) : (
            <span className="truncate">{note.title}</span>
          )}
        </div>

        {canEdit && (
          <div className="relative shrink-0" data-item-menu>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenItemMenu(isMenuOpen ? null : menuKey);
              }}
              className={`rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-opacity ${
                embedded ? 'p-1.5 min-w-[30px] min-h-[30px] flex items-center justify-center' : 'p-1'
              } ${
                isMenuOpen ? 'opacity-100 bg-slate-200/70 dark:bg-slate-700' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100'
              }`}
              title="Item actions"
              aria-label="Item actions"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {isMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-full mt-1 z-40 w-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    setRenamingNoteId(note.id);
                    setRenameText(note.title);
                    setOpenItemMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                  <span>Rename</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMovingNoteId(movingNoteId === note.id ? null : note.id);
                    setOpenItemMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <MoveRight className="w-3.5 h-3.5 text-slate-400" />
                  <span>Move to…</span>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenItemMenu(null);
                    setPendingDelete({ kind: 'note', id: note.id, title: note.title, type: note.type });
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderFolderBranch = (parentId: string | null, depth: number): React.ReactNode => {
    const childFolders = wsFolders.filter((f) => f.parentId === parentId);
    const childNotes = filteredNotes.filter((n) => n.folderId === parentId);

    return (
      <>
        {childFolders.map((folder) => {
          const isOpen = expandedFolders[folder.id] ?? true;
          const isDropOver = dragOverTarget === `folder:${folder.id}`;
          const menuKey = `folder:${folder.id}`;
          const isMenuOpen = openItemMenu === menuKey;

          return (
            <div key={folder.id}>
              <div
                draggable={canEdit}
                onDragStart={(e) => handleDragStartFolder(e, folder.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOverTarget(`folder:${folder.id}`);
                }}
                onDragLeave={() => setDragOverTarget(null)}
                onDrop={(e) => handleDropOnTarget(e, folder.id)}
                style={{ paddingLeft: `${depth * 12 + (embedded ? 4 : 4)}px` }}
                className={`group relative flex items-center justify-between gap-1 pr-1 rounded-md transition-colors ${
                  embedded ? 'py-1 text-xs min-h-[34px]' : 'py-1 text-xs min-h-[28px]'
                } ${
                  isDropOver
                    ? 'bg-blue-100 dark:bg-blue-900/50 ring-1 ring-blue-500'
                    : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleFolder(folder.id)}
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-left py-0.5"
                >
                  {isOpen ? (
                    <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                  )}
                  {isOpen ? (
                    <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  ) : (
                    <FolderIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                  )}
                  {renamingFolderId === folder.id ? (
                    <input
                      autoFocus
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={() => {
                        if (renameText.trim()) onRenameFolder(folder.id, renameText.trim());
                        setRenamingFolderId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (renameText.trim()) onRenameFolder(folder.id, renameText.trim());
                          setRenamingFolderId(null);
                        } else if (e.key === 'Escape') {
                          setRenamingFolderId(null);
                        }
                      }}
                      className="w-full bg-white dark:bg-slate-900 border border-blue-500 rounded px-1.5 py-0.5 text-xs"
                    />
                  ) : (
                    <span className="font-medium truncate">{folder.name}</span>
                  )}
                </button>

                {canEdit && (
                  <div className="relative shrink-0" data-item-menu>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenItemMenu(isMenuOpen ? null : menuKey);
                      }}
                      className={`rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-opacity ${
                        embedded ? 'p-1.5 min-w-[30px] min-h-[30px] flex items-center justify-center' : 'p-1'
                      } ${
                        isMenuOpen ? 'opacity-100 bg-slate-200/70 dark:bg-slate-700' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100'
                      }`}
                      title="Folder actions"
                      aria-label="Folder actions"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>

                    {isMenuOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-full mt-1 z-40 w-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenItemMenu(null);
                            onCreateNote('note', folder.id);
                          }}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <FileText className="w-3.5 h-3.5 text-slate-400" />
                          <span>New Note</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenItemMenu(null);
                            onCreateNote('canvas', folder.id);
                          }}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <PenTool className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>New Canvas</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenItemMenu(null);
                            onCreateNote('diagram', folder.id);
                          }}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <GitBranch className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>New Diagram</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedFolders((prev) => ({ ...prev, [folder.id]: true }));
                            setCreatingFolderParent(folder.id);
                            setNewFolderName('');
                            setOpenItemMenu(null);
                          }}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <FolderPlus className="w-3.5 h-3.5 text-slate-400" />
                          <span>New Subfolder</span>
                        </button>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingFolderId(folder.id);
                            setRenameText(folder.name);
                            setOpenItemMenu(null);
                          }}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenItemMenu(null);
                            setPendingDelete({ kind: 'folder', id: folder.id, name: folder.name });
                          }}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Folder</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {creatingFolderParent === folder.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newFolderName.trim()) {
                      onCreateFolder(folder.id, newFolderName.trim());
                      setCreatingFolderParent(undefined);
                      setNewFolderName('');
                    }
                  }}
                  style={{ paddingLeft: `${(depth + 1) * 12 + 8}px` }}
                  className="py-1 pr-2 flex gap-1"
                >
                  <input
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Subfolder name…"
                    className="flex-1 min-w-0 rounded border border-blue-500 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                  />
                  <button type="submit" className="px-2 py-1 rounded bg-blue-600 text-white text-xs font-medium">
                    Add
                  </button>
                </form>
              )}

              {isOpen && renderFolderBranch(folder.id, depth + 1)}
            </div>
          );
        })}
        {childNotes.map((note) => renderNoteRow(note, depth))}
      </>
    );
  };

  return (
    <div
      className={
        embedded
          ? 'flex flex-col bg-transparent'
          : 'h-full flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800'
      }
    >
      {/* Workspace Selector + Single Unified "+" Create Button */}
      <div
        className={
          embedded
            ? 'px-3 pt-2 pb-2 border-b border-slate-200 dark:border-slate-800 space-y-2 bg-white dark:bg-slate-950'
            : 'p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2'
        }
      >
        {!hideWorkspaceBar && (
        <div className="flex items-center gap-1.5" ref={createMenuRef}>
          <div className="relative flex-1 min-w-0">
            <select
              value={activeWorkspaceId}
              onChange={(e) => onSelectWorkspace(e.target.value)}
              aria-label="Select workspace"
              className="w-full h-8 appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-2.5 pr-8 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer truncate"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>

          {(canEdit || canCreateWorkspace) && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowCreateMenu((v) => !v)}
                className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white min-w-[32px] min-h-[32px] flex items-center justify-center transition-colors"
                title="Create new item or workspace"
                aria-label="Create new item or workspace"
              >
                <Plus className="w-4 h-4" />
              </button>

              {showCreateMenu && (
                <div className="absolute right-0 top-full mt-1.5 z-50 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 text-xs">
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateMenu(false);
                          onCreateNote('note', null);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>New Note</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateMenu(false);
                          onCreateNote('canvas', null);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <PenTool className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>New Canvas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateMenu(false);
                          onCreateNote('diagram', null);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <GitBranch className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>New Diagram</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateMenu(false);
                          setCreatingFolderParent(null);
                          setNewFolderName('');
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <FolderPlus className="w-3.5 h-3.5 text-slate-500" />
                        <span>New Folder</span>
                      </button>
                      {onOpenImport && (
                        <>
                          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                          <button
                            type="button"
                            onClick={() => {
                              setShowCreateMenu(false);
                              onOpenImport();
                            }}
                            className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Upload className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Import File…</span>
                          </button>
                        </>
                      )}
                    </>
                  )}
                  {canCreateWorkspace && (
                    <>
                      {canEdit && <div className="my-1 border-t border-slate-100 dark:border-slate-800" />}
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateMenu(false);
                          setCreatingWs(true);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-blue-600 dark:text-blue-400 font-medium hover:bg-blue-50 dark:hover:bg-blue-950/40"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>New Workspace</span>
                      </button>
                    </>
                  )}
                  {canEdit && onDeleteWorkspace && activeWorkspaceId && (
                    <>
                      {!canCreateWorkspace && <div className="my-1 border-t border-slate-100 dark:border-slate-800" />}
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateMenu(false);
                          onDeleteWorkspace(activeWorkspaceId);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Workspace</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {creatingWs && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newWsName.trim()) {
                onCreateWorkspace(newWsName.trim(), newWsColor);
                setNewWsName('');
                setCreatingWs(false);
              }
            }}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 space-y-2"
          >
            <input
              autoFocus
              type="text"
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="Workspace name…"
              className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {WS_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewWsColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-3.5 h-3.5 rounded-full ${newWsColor === c ? 'ring-2 ring-offset-1 ring-blue-600' : ''}`}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setCreatingWs(false)} className="text-[11px] text-slate-500">
                  Cancel
                </button>
                <button type="submit" className="px-2 py-1 rounded bg-blue-600 text-white text-[11px] font-medium">
                  Create
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Concise 1-Row Search + Filter Toggle */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={embedded ? 'Search folders, notes, canvases…' : 'Search…'}
              className={`w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                embedded ? 'pl-8 pr-7 py-1.5 text-xs min-h-[36px]' : 'pl-7 pr-6 py-1 text-xs rounded-md dark:bg-slate-950'
              }`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`relative rounded-lg border transition-colors shrink-0 flex items-center justify-center ${
              embedded ? 'min-w-[36px] min-h-[36px] px-2' : 'p-1.5 rounded-md text-xs'
            } ${
              showFilters || hasActiveFilters
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
            title="Filter by type, category, or tag"
            aria-label="Toggle filters"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Collapsible Concise Filter Panel */}
        {showFilters && (
          <div className="pt-1 space-y-1.5">
            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
              {(['all', 'note', 'canvas', 'diagram'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`flex-1 py-0.5 rounded text-[11px] font-medium capitalize transition-colors whitespace-nowrap ${
                    typeFilter === t
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t === 'all' ? 'All' : t}
                </button>
              ))}
            </div>

            {(wsCategories.length > 0 || allUsedTags.length > 0) && (
              <div className="grid grid-cols-2 gap-1">
                <select
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  aria-label="Filter by category"
                  className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-[11px] text-slate-700 dark:text-slate-300"
                >
                  <option value="all">Category: All</option>
                  {wsCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  aria-label="Filter by tag"
                  className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-[11px] text-slate-700 dark:text-slate-300"
                >
                  <option value="all">Tag: All</option>
                  {allUsedTags.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setCatFilter('all');
                  setTagFilter('all');
                }}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Compact Explorer Header */}
      <div className={embedded ? 'px-2.5 pt-1.5 pb-0.5 flex items-center justify-between' : 'px-2.5 pt-2 pb-1 flex items-center justify-between'}>
        <span className="text-[11px] font-semibold text-slate-400">
          {isFiltering ? `Results (${filteredNotes.length})` : 'Explorer'}
        </span>
      </div>

      {creatingFolderParent === null && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newFolderName.trim()) {
              onCreateFolder(null, newFolderName.trim());
              setCreatingFolderParent(undefined);
              setNewFolderName('');
            }
          }}
          className="px-2.5 py-1 flex gap-1"
        >
          <input
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Folder name…"
            className="flex-1 min-w-0 rounded border border-blue-500 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
          />
          <button type="submit" className="px-2 py-1 rounded bg-blue-600 text-white text-xs font-medium">
            Add
          </button>
        </form>
      )}

      {/* Move-to-folder helper */}
      {movingNoteId && (
        <div className="mx-2.5 my-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 p-2 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-800 dark:text-slate-100">
            <span>Move item to:</span>
            <button type="button" onClick={() => setMovingNoteId(null)} className="text-slate-500">
              Cancel
            </button>
          </div>
          <select
            defaultValue=""
            onChange={(e) => {
              const val = e.target.value === '__root__' ? null : e.target.value;
              onMoveNote(movingNoteId, val);
              setMovingNoteId(null);
            }}
            className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
          >
            <option value="" disabled>
              Select destination…
            </option>
            <option value="__root__">Workspace Root</option>
            {wsFolders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Compact Hierarchical Folder & Note Tree */}
      <div
        className={`${
          embedded ? 'px-1.5 pb-4 space-y-0' : 'flex-1 overflow-y-auto px-1.5 pb-6 space-y-0.5'
        } ${dragOverTarget === 'root' ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverTarget('root');
        }}
        onDragLeave={() => setDragOverTarget(null)}
        onDrop={(e) => handleDropOnTarget(e, null)}
      >
        {isFiltering ? (
          filteredNotes.length > 0 ? (
            filteredNotes.map((n) => renderNoteRow(n, 0))
          ) : (
            <p className="text-xs text-slate-400 px-3 py-6 text-center">No matching items found.</p>
          )
        ) : (
          renderFolderBranch(null, 0)
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.kind === 'folder'
            ? `Delete folder "${pendingDelete.name}"?`
            : `Delete ${pendingDelete?.type || 'item'}?`
        }
        description={
          pendingDelete?.kind === 'folder' ? (
            <>
              Subfolders inside <strong>{pendingDelete.name}</strong> will also be removed. Notes inside will be moved to the workspace root.
            </>
          ) : (
            <>
              Are you sure you want to permanently delete <strong>{pendingDelete?.title}</strong>? This action cannot be undone.
            </>
          )
        }
        confirmLabel={pendingDelete?.kind === 'folder' ? 'Delete Folder' : 'Delete'}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === 'folder') {
            onDeleteFolder(pendingDelete.id);
          } else {
            onDeleteNote(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
};
