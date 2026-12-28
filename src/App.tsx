import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Eye,
  FileText,
  FolderInput,
  FolderOpen,
  Hash,
  Info,
  KeyRound,
  Layers,
  Link2,
  LogOut,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  MoreHorizontal,
  PanelLeft,
  PenLine,
  Plus,
  RotateCcw,
  Share2,
  Shield,
  SlidersHorizontal,
  Sun,
  Tag as TagIcon,
  Trash2,
  Type,
  User as UserIcon,
  UserCog,
  X,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthView } from './components/AuthView';
import { DeleteWorkspaceModal, type WorkspaceDeletePayload } from './components/ConfirmModal';
import { DiagramEditor } from './components/DiagramEditor';
import { ImportModal } from './components/ImportModal';
import { ItemPropertiesModal } from './components/ItemPropertiesModal';
import { ConceptMark, OfflineIndicator, PWAInstallButton } from './components/KernoMark';
import { MarkdownEditor } from './components/MarkdownEditor';
import { MigrationPage } from './components/MigrationPage';
import {
  MobileCreateSheet,
  MobileNotesView,
  MobileProfileView,
  MobileWorkspacesView,
} from './components/MobileViews';
import { getUserInitials, ProfileModal, type ProfileModalTab } from './components/ProfileModal';
import { ShareModal } from './components/ShareModal';
import { SharedNoteView } from './components/SharedNoteView';
import { SidebarTree } from './components/SidebarTree';
import { SketchCanvas } from './components/SketchCanvas';
import { TagsCategoriesModal } from './components/TagsCategoriesModal';
import { apiFetch, ApiError, CLIENT_ID } from './lib/api';
import {
  enqueueOfflineMutation,
  getQueuedMutations,
  loadOfflineSnapshot,
  removeQueuedMutation,
  saveOfflineSnapshot,
  type WorkspaceSnapshot,
} from './lib/offlineDb';
import { useOnlineStatus } from './lib/usePWAInstall';
import type { Category, Folder, ItemType, NoteItem, SyncEvent, Tag, User, Workspace } from './types';

function extractShareTokenFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const qToken = params.get('share');
  if (qToken) return qToken;
  const match = window.location.pathname.match(/^\/share\/([A-Za-z0-9_-]+)$/);
  return match ? match[1] : null;
}

const LAST_OPENED_KEY_PREFIX = 'kerno_last_opened_';

interface LastOpenedState {
  workspaceId: string;
  noteId: string | null;
}

function readLastOpened(userId: string): LastOpenedState | null {
  try {
    const raw = localStorage.getItem(`${LAST_OPENED_KEY_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastOpenedState>;
    if (typeof parsed.workspaceId === 'string' && parsed.workspaceId) {
      return {
        workspaceId: parsed.workspaceId,
        noteId: typeof parsed.noteId === 'string' && parsed.noteId ? parsed.noteId : null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveLastOpened(userId: string, workspaceId: string, noteId: string | null): void {
  try {
    localStorage.setItem(
      `${LAST_OPENED_KEY_PREFIX}${userId}`,
      JSON.stringify({ workspaceId, noteId })
    );
  } catch {
    // ignore storage errors
  }
}

export default function App() {
  const [shareToken, setShareToken] = useState<string | null>(() => extractShareTokenFromUrl());
  const isOnline = useOnlineStatus();

  // Auth state
  const [authChecked, setAuthChecked] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('kerno_theme') === 'dark';
  });

  // Workspace data state
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);

  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  // Preview Mode by default whenever opening a note, canvas, or diagram
  const [isEditing, setIsEditing] = useState(false);
  // Normal mode by default; user toggles full-screen mode explicitly for canvas & diagram
  const [isVisualFullScreen, setIsVisualFullScreen] = useState(false);
  const [showMetaPopover, setShowMetaPopover] = useState(false);
  const [explorerDrawerOpen, setExplorerDrawerOpen] = useState(false);
  const [showShareModal, setShowShareModal] = useState<'active' | 'all' | null>(null);
  const [showTagsModal, setShowTagsModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showMigrationPage, setShowMigrationPage] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<ProfileModalTab | null>(null);
  const [showPropertiesModal, setShowPropertiesModal] = useState(false);
  const [showDocMenu, setShowDocMenu] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [workspaceToDelete, setWorkspaceToDelete] = useState<Workspace | null>(null);

  // Mobile-only single-scroll full-screen view state
  const [mobileView, setMobileView] = useState<'doc' | 'explorer' | 'notes' | 'workspaces' | 'profile'>('notes');
  const [mobileDocReturnView, setMobileDocReturnView] = useState<'explorer' | 'notes'>('notes');
  const [mobileProfileSubView, setMobileProfileSubView] = useState<
    null | 'change-profile' | 'change-password' | 'tags' | 'links' | 'migrate' | 'admin'
  >(null);
  const [showMobileCreateSheet, setShowMobileCreateSheet] = useState(false);
  const [noteFontSize, setNoteFontSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('kerno_note_font_size'));
      if (Number.isFinite(saved) && saved >= 12 && saved <= 28) return saved;
    } catch {
      // ignore storage errors
    }
    return 16;
  });
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('kerno_sidebar_width'));
      if (Number.isFinite(saved) && saved >= 200 && saved <= 520) return saved;
    } catch {
      // ignore storage errors
    }
    return 288;
  });
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);

  // Toast / Auto-save notification state
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'info' | 'warn' } | null>(null);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);

  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastLocalEditRef = useRef<number>(0);
  const restoredUserRef = useRef<string | null>(null);
  const metaPopoverRef = useRef<HTMLDivElement | null>(null);
  const optionsMenuRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const docMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileDocMenuRef = useRef<HTMLDivElement | null>(null);

  const showNotification = useCallback((message: string, tone: 'success' | 'info' | 'warn' = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('kerno_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Persist snapshot to IndexedDB whenever workspace data updates
  useEffect(() => {
    if (!user || workspaces.length === 0) return;
    saveOfflineSnapshot(user.id, { workspaces, folders, notes, categories, tags });
  }, [user, workspaces, folders, notes, categories, tags]);

  // Persist last opened workspace and note per user
  useEffect(() => {
    if (!user || !activeWorkspaceId) return;
    if (restoredUserRef.current !== user.id) return;
    saveLastOpened(user.id, activeWorkspaceId, activeNoteId);
  }, [user, activeWorkspaceId, activeNoteId]);

  const applySnapshot = useCallback((snap: WorkspaceSnapshot, userId?: string) => {
    setWorkspaces(snap.workspaces);
    setFolders(snap.folders);
    setNotes(snap.notes);
    setCategories(snap.categories);
    setTags(snap.tags);

    if (userId && restoredUserRef.current !== userId) {
      restoredUserRef.current = userId;
      const saved = readLastOpened(userId);
      if (saved && snap.workspaces.some((w) => w.id === saved.workspaceId)) {
        setActiveWorkspaceId(saved.workspaceId);
        const restoredNote = saved.noteId
          ? snap.notes.find((n) => n.id === saved.noteId && n.workspaceId === saved.workspaceId)
          : null;
        setActiveNoteId(restoredNote?.id || null);
        if (restoredNote) {
          setMobileView('doc');
        }
        return;
      }
      const initialWsId = snap.workspaces[0]?.id || '';
      setActiveWorkspaceId(initialWsId);
      const initialNote = snap.notes.find((n) => n.workspaceId === initialWsId) || null;
      setActiveNoteId(initialNote?.id || null);
      return;
    }

    setActiveWorkspaceId((prev) => {
      if (prev && snap.workspaces.some((w) => w.id === prev)) return prev;
      return snap.workspaces[0]?.id || '';
    });
    setActiveNoteId((prev) => {
      if (prev === null) return null;
      if (snap.notes.some((n) => n.id === prev)) return prev;
      return null;
    });
  }, []);

  const fetchSnapshot = useCallback(
    async (userId: string) => {
      try {
        const snap = await apiFetch<WorkspaceSnapshot>('/api/sync/snapshot');
        applySnapshot(snap, userId);
        await saveOfflineSnapshot(userId, snap);
      } catch {
        const cached = await loadOfflineSnapshot(userId);
        if (cached) {
          applySnapshot(cached, userId);
          showNotification('Loaded cached offline workspace', 'warn');
        }
      }
    },
    [applySnapshot, showNotification]
  );

  // Replay queued offline mutations when back online
  const flushOfflineQueue = useCallback(async () => {
    if (!user || !navigator.onLine) return;
    const queue = await getQueuedMutations();
    setPendingQueueCount(queue.length);
    if (queue.length === 0) return;

    let synced = 0;
    for (const item of queue) {
      try {
        await apiFetch(item.url, {
          method: item.method,
          body: item.body !== undefined ? JSON.stringify(item.body) : undefined,
        });
        await removeQueuedMutation(item.id);
        synced++;
      } catch (err) {
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
          // Drop unrecoverable 4xx conflict
          await removeQueuedMutation(item.id);
        } else {
          break;
        }
      }
    }

    const remaining = await getQueuedMutations();
    setPendingQueueCount(remaining.length);
    if (synced > 0) {
      await fetchSnapshot(user.id);
      showNotification(`Synced ${synced} offline change(s)`, 'info');
    }
  }, [user, fetchSnapshot, showNotification]);

  useEffect(() => {
    if (isOnline && user) {
      flushOfflineQueue();
    }
  }, [isOnline, user, flushOfflineQueue]);

  // Initial session check
  useEffect(() => {
    if (shareToken) {
      setAuthChecked(true);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const statusRes = await apiFetch<{ needsAdminSetup: boolean }>('/api/auth/status');
        if (!cancelled) setNeedsAdminSetup(statusRes.needsAdminSetup);
      } catch {
        // Offline fallback handled below
      }

      try {
        const meRes = await apiFetch<{ user: User }>('/api/auth/me');
        if (!cancelled) {
          setUser(meRes.user);
          localStorage.setItem('kerno_last_user', JSON.stringify(meRes.user));
          await fetchSnapshot(meRes.user.id);
        }
      } catch (err) {
        // If network error while offline, restore last logged-in user + IndexedDB snapshot
        if (!navigator.onLine) {
          const cachedUserRaw = localStorage.getItem('kerno_last_user');
          if (cachedUserRaw && !cancelled) {
            const cachedUser = JSON.parse(cachedUserRaw) as User;
            setUser(cachedUser);
            const snap = await loadOfflineSnapshot(cachedUser.id);
            if (snap) applySnapshot(snap, cachedUser.id);
          }
        } else if (err instanceof ApiError && err.status === 401) {
          localStorage.removeItem('kerno_last_user');
        }
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [shareToken, fetchSnapshot, applySnapshot]);

  // Real-time WebSocket connection for cross-device sync
  useEffect(() => {
    if (!user || shareToken) return;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed || !navigator.onLine) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws?clientId=${encodeURIComponent(CLIENT_ID)}`);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as SyncEvent;
          if (msg.originClientId === CLIENT_ID) return;

          if (msg.type === 'workspace:created') {
            const wsItem = msg.payload as Workspace;
            setWorkspaces((prev) => (prev.some((w) => w.id === wsItem.id) ? prev : [...prev, wsItem]));
          } else if (msg.type === 'workspace:updated') {
            const wsItem = msg.payload as Workspace;
            setWorkspaces((prev) => prev.map((w) => (w.id === wsItem.id ? wsItem : w)));
          } else if (msg.type === 'workspace:deleted') {
            const { id, migratedCount } = msg.payload as { id: string; migratedCount?: number };
            setWorkspaces((prev) => prev.filter((w) => w.id !== id));
            if (migratedCount && migratedCount > 0) {
              fetchSnapshot(user.id);
            } else {
              setFolders((prev) => prev.filter((f) => f.workspaceId !== id));
              setNotes((prev) => prev.filter((n) => n.workspaceId !== id));
            }
          } else if (msg.type === 'folder:created') {
            const f = msg.payload as Folder;
            setFolders((prev) => (prev.some((x) => x.id === f.id) ? prev : [...prev, f]));
          } else if (msg.type === 'folder:updated') {
            const f = msg.payload as Folder;
            setFolders((prev) => prev.map((x) => (x.id === f.id ? f : x)));
          } else if (msg.type === 'folder:deleted') {
            const { id } = msg.payload as { id: string };
            setFolders((prev) => prev.filter((x) => x.id !== id));
          } else if (msg.type === 'note:created') {
            const n = msg.payload as NoteItem;
            setNotes((prev) => (prev.some((x) => x.id === n.id) ? prev : [n, ...prev]));
          } else if (msg.type === 'note:updated') {
            const n = msg.payload as NoteItem;
            // Avoid overwriting active editor mid-burst (<1.2s)
            if (n.id === activeNoteId && Date.now() - lastLocalEditRef.current < 1200) {
              return;
            }
            setNotes((prev) => prev.map((x) => (x.id === n.id ? n : x)));
            showNotification(`Synced "${n.title}" across devices`, 'info');
          } else if (msg.type === 'note:deleted') {
            const { id } = msg.payload as { id: string };
            setNotes((prev) => prev.filter((x) => x.id !== id));
          } else if (msg.type === 'category:updated' || msg.type === 'tag:updated' || msg.type === 'bulk:updated') {
            fetchSnapshot(user.id);
          }
        } catch {
          // ignore malformed event
        }
      };

      ws.onclose = () => {
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [user, shareToken, activeNoteId, fetchSnapshot, showNotification]);

  // Helper to run mutation online or queue offline
  const mutateWithOffline = useCallback(
    async (
      method: 'POST' | 'PATCH' | 'DELETE',
      url: string,
      body?: unknown,
      saveNotice = 'Saved'
    ) => {
      if (!navigator.onLine) {
        await enqueueOfflineMutation({ method, url, body });
        const q = await getQueuedMutations();
        setPendingQueueCount(q.length);
        showNotification(`${saveNotice} offline · Will sync`, 'warn');
        return null;
      }
      try {
        const res = await apiFetch(url, {
          method,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        showNotification(saveNotice, 'success');
        return res;
      } catch (err) {
        if (!navigator.onLine || !(err instanceof ApiError)) {
          await enqueueOfflineMutation({ method, url, body });
          const q = await getQueuedMutations();
          setPendingQueueCount(q.length);
          showNotification(`${saveNotice} offline · Will sync`, 'warn');
        } else {
          showNotification(err.message, 'warn');
        }
        return null;
      }
    },
    [showNotification]
  );

  // Active note and workspace references
  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) || null,
    [notes, activeNoteId]
  );

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) || null,
    [workspaces, activeWorkspaceId]
  );

  const canEditWorkspace = Boolean(user && user.role !== 'viewer');

  const selectNote = useCallback((noteId: string) => {
    setActiveNoteId(noteId);
    setIsEditing(false); // Preview mode by default
    setIsVisualFullScreen(false);
    setShowMetaPopover(false);
    setShowMigrationPage(false);
    setExplorerDrawerOpen(false);
    setMobileView((prev) => {
      if (prev === 'explorer' || prev === 'notes') {
        setMobileDocReturnView(prev);
      }
      return 'doc';
    });
    setMobileProfileSubView(null);
  }, []);

  const handleSelectWorkspace = useCallback(
    (wsId: string) => {
      if (wsId === activeWorkspaceId) {
        setShowMigrationPage(false);
        setExplorerDrawerOpen(false);
        return;
      }
      setActiveWorkspaceId(wsId);
      setActiveNoteId(null);
      setIsEditing(false);
      setIsVisualFullScreen(false);
      setShowMigrationPage(false);
      setShowMetaPopover(false);
      setExplorerDrawerOpen(false);
    },
    [activeWorkspaceId]
  );

  // Workspace, Folder, Note actions
  const handleCreateWorkspace = async (name: string, color: string) => {
    if (!user) return;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const ws: Workspace = { id, ownerId: user.id, name, description: '', color, createdAt: now, updatedAt: now };
    setWorkspaces((prev) => [...prev, ws]);
    setActiveWorkspaceId(id);
    setActiveNoteId(null);
    await mutateWithOffline('POST', '/api/workspaces', { id, name, color }, 'Workspace created');
  };

  const handleConfirmDeleteWorkspace = async (payload: WorkspaceDeletePayload) => {
    const { workspaceId, migrateMode, targetWorkspaceId, noteIds } = payload;
    setWorkspaceToDelete(null);

    const remainingWorkspaces = workspaces.filter((w) => w.id !== workspaceId);
    if (remainingWorkspaces.length === 0) {
      showNotification('Cannot delete your last remaining workspace', 'warn');
      return;
    }

    const nextActiveWsId =
      activeWorkspaceId === workspaceId
        ? targetWorkspaceId && remainingWorkspaces.some((w) => w.id === targetWorkspaceId)
          ? targetWorkspaceId
          : remainingWorkspaces[0].id
        : activeWorkspaceId;

    const selectedSet = new Set(noteIds || []);

    setWorkspaces(remainingWorkspaces);
    setCategories((prev) => prev.filter((c) => c.workspaceId !== workspaceId));
    if (migrateMode === 'all' && targetWorkspaceId) {
      setFolders((prev) =>
        prev.map((f) => (f.workspaceId === workspaceId ? { ...f, workspaceId: targetWorkspaceId } : f))
      );
      setNotes((prev) =>
        prev.map((n) =>
          n.workspaceId === workspaceId
            ? { ...n, workspaceId: targetWorkspaceId, categoryId: null }
            : n
        )
      );
    } else if (migrateMode === 'selected' && targetWorkspaceId) {
      setFolders((prev) => prev.filter((f) => f.workspaceId !== workspaceId));
      setNotes((prev) =>
        prev
          .filter((n) => n.workspaceId !== workspaceId || selectedSet.has(n.id))
          .map((n) =>
            n.workspaceId === workspaceId && selectedSet.has(n.id)
              ? { ...n, workspaceId: targetWorkspaceId, folderId: null, categoryId: null }
              : n
          )
      );
    } else {
      setFolders((prev) => prev.filter((f) => f.workspaceId !== workspaceId));
      setNotes((prev) => prev.filter((n) => n.workspaceId !== workspaceId));
    }

    if (activeWorkspaceId === workspaceId) {
      setActiveWorkspaceId(nextActiveWsId);
      setActiveNoteId(null);
      setIsEditing(false);
      setIsVisualFullScreen(false);
    }

    const notice =
      migrateMode === 'all'
        ? 'Workspace deleted & items migrated'
        : migrateMode === 'selected'
        ? `Workspace deleted & ${selectedSet.size} item(s) migrated`
        : 'Workspace deleted';

    await mutateWithOffline(
      'DELETE',
      `/api/workspaces/${workspaceId}`,
      { migrateMode, targetWorkspaceId, noteIds },
      notice
    );

    if (user && navigator.onLine) {
      await fetchSnapshot(user.id);
    }
  };

  const handleCreateFolder = async (parentId: string | null, name: string) => {
    if (!activeWorkspaceId) return;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const folder: Folder = {
      id,
      workspaceId: activeWorkspaceId,
      parentId,
      name,
      sortOrder: folders.length,
      createdAt: now,
      updatedAt: now,
    };
    setFolders((prev) => [...prev, folder]);
    await mutateWithOffline('POST', '/api/folders', { id, workspaceId: activeWorkspaceId, parentId, name }, 'Folder created');
  };

  const handleRenameFolder = async (id: string, name: string) => {
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, name } : f)));
    await mutateWithOffline('PATCH', `/api/folders/${id}`, { name }, 'Folder renamed');
  };

  const collectLocalSubtreeIds = useCallback(
    (rootIds: string[]): Set<string> => {
      const subtree = new Set<string>(rootIds);
      const queue = [...rootIds];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const f of folders) {
          if (f.parentId === cur && !subtree.has(f.id)) {
            subtree.add(f.id);
            queue.push(f.id);
          }
        }
      }
      return subtree;
    },
    [folders]
  );

  const handleDeleteFolder = async (
    id: string,
    options?: { fileAction: 'move' | 'delete'; targetFolderId: string | null }
  ) => {
    const fileAction = options?.fileAction ?? 'move';
    const targetFolderId = fileAction === 'move' ? (options?.targetFolderId ?? null) : null;
    const subtree = collectLocalSubtreeIds([id]);

    const subtreeNoteIds = notes
      .filter((n) => n.folderId !== null && subtree.has(n.folderId))
      .map((n) => n.id);

    setFolders((prev) => prev.filter((f) => !subtree.has(f.id)));
    if (fileAction === 'delete') {
      const removedNoteIds = new Set(subtreeNoteIds);
      setNotes((prev) => prev.filter((n) => !removedNoteIds.has(n.id)));
      if (activeNoteId && removedNoteIds.has(activeNoteId)) {
        const remaining = notes.filter(
          (n) => !removedNoteIds.has(n.id) && n.workspaceId === activeWorkspaceId
        );
        setActiveNoteId(remaining[0]?.id || null);
        setIsEditing(false);
        setIsVisualFullScreen(false);
        setShowMetaPopover(false);
        setMobileView((prev) => (prev === 'doc' ? mobileDocReturnView : prev));
      }
    } else {
      setNotes((prev) =>
        prev.map((n) =>
          n.folderId !== null && subtree.has(n.folderId) ? { ...n, folderId: targetFolderId } : n
        )
      );
    }

    const notice =
      subtreeNoteIds.length === 0
        ? 'Folder deleted'
        : fileAction === 'delete'
        ? `Folder & ${subtreeNoteIds.length} ${subtreeNoteIds.length === 1 ? 'file' : 'files'} deleted`
        : `Folder deleted & ${subtreeNoteIds.length} ${subtreeNoteIds.length === 1 ? 'file' : 'files'} moved`;
    await mutateWithOffline(
      'DELETE',
      `/api/folders/${id}`,
      { fileAction, targetFolderId },
      notice
    );
    if (user && navigator.onLine) {
      await fetchSnapshot(user.id);
    }
  };

  const handleMoveFolder = async (folderId: string, newParentId: string | null) => {
    // Client-side cycle prevention
    let cur = newParentId;
    while (cur) {
      if (cur === folderId) return;
      const parent = folders.find((f) => f.id === cur);
      cur = parent ? parent.parentId : null;
    }
    setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, parentId: newParentId } : f)));
    await mutateWithOffline('PATCH', `/api/folders/${folderId}`, { parentId: newParentId }, 'Folder moved');
  };

  const handleCreateNote = async (type: ItemType, folderId: string | null, customTitle?: string) => {
    if (!activeWorkspaceId || !user) return;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const title =
      customTitle ||
      (type === 'canvas' ? 'Untitled Sketch' : type === 'diagram' ? 'Untitled Diagram' : 'Untitled Note');
    const content =
      type === 'canvas'
        ? JSON.stringify({ elements: [] })
        : type === 'diagram'
        ? JSON.stringify({ nodes: [], edges: [] })
        : `# ${title}\n\n`;

    const newNote: NoteItem = {
      id,
      workspaceId: activeWorkspaceId,
      folderId,
      categoryId: null,
      title,
      type,
      content,
      tags: [],
      sortOrder: 0,
      createdBy: user.username,
      updatedBy: user.username,
      createdAt: now,
      updatedAt: now,
    };

    setNotes((prev) => [newNote, ...prev]);
    setActiveNoteId(id);
    setIsEditing(true); // Newly created items open directly in Edit mode
    setIsVisualFullScreen(false);
    setShowMetaPopover(false);
    setExplorerDrawerOpen(false);
    setMobileView('doc');
    setMobileProfileSubView(null);
    await mutateWithOffline(
      'POST',
      '/api/notes',
      { id, workspaceId: activeWorkspaceId, folderId, title, type, content },
      'Created & saved'
    );
  };

  const handleImportItem = async (payload: { type: ItemType; title: string; content: string }) => {
    if (!activeWorkspaceId || !user) return;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const title = payload.title.trim() || `Imported ${payload.type}`;
    const newNote: NoteItem = {
      id,
      workspaceId: activeWorkspaceId,
      folderId: null,
      categoryId: null,
      title,
      type: payload.type,
      content: payload.content,
      tags: [],
      sortOrder: 0,
      createdBy: user.username,
      updatedBy: user.username,
      createdAt: now,
      updatedAt: now,
    };

    setNotes((prev) => [newNote, ...prev]);
    setActiveNoteId(id);
    setIsEditing(false); // Preview mode so imported content is immediately viewable
    setIsVisualFullScreen(false);
    setShowMetaPopover(false);
    setExplorerDrawerOpen(false);
    setMobileView('doc');
    setMobileProfileSubView(null);
    await mutateWithOffline(
      'POST',
      '/api/notes',
      { id, workspaceId: activeWorkspaceId, folderId: null, title, type: payload.type, content: payload.content },
      'Imported & saved'
    );
  };

  const handleMoveNote = async (noteId: string, folderId: string | null) => {
    setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, folderId } : n)));
    await mutateWithOffline('PATCH', `/api/notes/${noteId}`, { folderId }, 'Moved');
  };

  const handleDeleteNote = async (noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    if (activeNoteId === noteId) {
      const remaining = notes.filter((n) => n.id !== noteId && n.workspaceId === activeWorkspaceId);
      setActiveNoteId(remaining[0]?.id || null);
      setIsEditing(false);
      setIsVisualFullScreen(false);
      setShowMetaPopover(false);
      setMobileView((prev) => (prev === 'doc' ? mobileDocReturnView : prev));
    }
    await mutateWithOffline('DELETE', `/api/notes/${noteId}`, undefined, 'Deleted');
  };

  const handleBulkMove = async (payload: {
    folderIds: string[];
    noteIds: string[];
    targetWorkspaceId: string;
    targetFolderId: string | null;
  }): Promise<boolean> => {
    if (!user) return false;
    if (!navigator.onLine) {
      showNotification('Bulk move requires an internet connection', 'warn');
      return false;
    }
    try {
      const res = await apiFetch<{ ok: boolean; movedFolders: number; movedNotes: number }>(
        '/api/bulk/move',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      await fetchSnapshot(user.id);
      const parts: string[] = [];
      if (res.movedFolders > 0) parts.push(`${res.movedFolders} ${res.movedFolders === 1 ? 'folder' : 'folders'}`);
      if (res.movedNotes > 0) parts.push(`${res.movedNotes} ${res.movedNotes === 1 ? 'item' : 'items'}`);
      const label = parts.join(' and ') || 'Selected items';
      showNotification(`Moved ${label}`, 'success');
      return true;
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Failed to move items', 'warn');
      return false;
    }
  };

  const handleBulkDelete = async (payload: {
    folderIds: string[];
    noteIds: string[];
    fileAction?: 'move' | 'delete';
    targetFolderId?: string | null;
  }): Promise<boolean> => {
    if (!user) return false;
    if (!navigator.onLine) {
      showNotification('Bulk delete requires an internet connection', 'warn');
      return false;
    }
    try {
      const fileAction = payload.fileAction ?? 'move';
      const targetFolderId = fileAction === 'move' ? (payload.targetFolderId ?? null) : null;
      const res = await apiFetch<{
        ok: boolean;
        deletedFolders: number;
        deletedNotes: number;
        movedNotes?: number;
      }>('/api/bulk/delete', {
        method: 'POST',
        body: JSON.stringify({
          folderIds: payload.folderIds,
          noteIds: payload.noteIds,
          fileAction,
          targetFolderId,
        }),
      });
      const deletedNoteSet = new Set(payload.noteIds);
      if (fileAction === 'delete' && payload.folderIds.length > 0) {
        const subtree = collectLocalSubtreeIds(payload.folderIds);
        for (const n of notes) {
          if (n.folderId !== null && subtree.has(n.folderId)) {
            deletedNoteSet.add(n.id);
          }
        }
      }
      if (activeNoteId && deletedNoteSet.has(activeNoteId)) {
        const remaining = notes.filter(
          (n) => !deletedNoteSet.has(n.id) && n.workspaceId === activeWorkspaceId
        );
        setActiveNoteId(remaining[0]?.id || null);
        setIsEditing(false);
        setIsVisualFullScreen(false);
        setShowMetaPopover(false);
        setMobileView((prev) => (prev === 'doc' ? mobileDocReturnView : prev));
      }
      await fetchSnapshot(user.id);
      const parts: string[] = [];
      if (res.deletedFolders > 0) parts.push(`${res.deletedFolders} ${res.deletedFolders === 1 ? 'folder' : 'folders'}`);
      if (res.deletedNotes > 0) parts.push(`${res.deletedNotes} ${res.deletedNotes === 1 ? 'item' : 'items'}`);
      const label = parts.join(' and ') || 'Selected items';
      const movedSuffix =
        res.movedNotes && res.movedNotes > 0
          ? ` (moved ${res.movedNotes} ${res.movedNotes === 1 ? 'file' : 'files'})`
          : '';
      showNotification(`Deleted ${label}${movedSuffix}`, 'success');
      return true;
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Failed to delete items', 'warn');
      return false;
    }
  };

  // Auto-save note updates with debounce + notification
  const scheduleNoteSave = useCallback(
    (noteId: string, patch: Partial<Pick<NoteItem, 'title' | 'content' | 'categoryId' | 'tags'>>) => {
      lastLocalEditRef.current = Date.now();
      setNotes((prev) =>
        prev.map((n) =>
          n.id === noteId ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
        )
      );

      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        await mutateWithOffline('PATCH', `/api/notes/${noteId}`, patch, 'Auto-saved');
      }, 650);
    },
    [mutateWithOffline]
  );

  // Tags & Categories actions
  const handleCreateCategory = async (workspaceId: string, name: string, color: string) => {
    const res = (await mutateWithOffline('POST', '/api/categories', { workspaceId, name, color }, 'Category added')) as {
      category?: Category;
    } | null;
    if (res?.category) {
      setCategories((prev) => [...prev, res.category!]);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setNotes((prev) => prev.map((n) => (n.categoryId === id ? { ...n, categoryId: null } : n)));
    await mutateWithOffline('DELETE', `/api/categories/${id}`, undefined, 'Category deleted');
  };

  const handleCreateTag = async (workspaceId: string, name: string) => {
    const res = (await mutateWithOffline('POST', '/api/tags', { workspaceId, name }, 'Tag added')) as {
      tag?: Tag;
    } | null;
    if (res?.tag) {
      setTags((prev) => (prev.some((t) => t.id === res.tag!.id) ? prev : [...prev, res.tag!]));
    }
  };

  const handleRenameTag = async (id: string, name: string) => {
    const target = tags.find((t) => t.id === id);
    if (!target) return;
    const clean = name.trim().toLowerCase().replace(/^#/, '');
    setTags((prev) => prev.map((t) => (t.id === id ? { ...t, name: clean } : t)));
    setNotes((prev) =>
      prev.map((n) =>
        n.tags.includes(target.name)
          ? { ...n, tags: Array.from(new Set(n.tags.map((x) => (x === target.name ? clean : x)))) }
          : n
      )
    );
    await mutateWithOffline('PATCH', `/api/tags/${id}`, { name: clean }, 'Tag renamed');
  };

  const handleDeleteTag = async (id: string) => {
    const target = tags.find((t) => t.id === id);
    setTags((prev) => prev.filter((t) => t.id !== id));
    if (target) {
      setNotes((prev) => prev.map((n) => ({ ...n, tags: n.tags.filter((x) => x !== target.name) })));
    }
    await mutateWithOffline('DELETE', `/api/tags/${id}`, undefined, 'Tag removed');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    localStorage.removeItem('kerno_last_user');
    restoredUserRef.current = null;
    setUser(null);
    setWorkspaces([]);
    setFolders([]);
    setNotes([]);
    setActiveWorkspaceId('');
    setActiveNoteId(null);
    setShowMigrationPage(false);
    setMobileProfileSubView(null);
  };

  const isFullScreen = Boolean(activeNote) && isVisualFullScreen;

  const startSidebarResize = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = sidebarWidth;
      let latestWidth = startWidth;
      setIsResizingSidebar(true);

      const onMove = (ev: PointerEvent) => {
        const next = Math.max(200, Math.min(520, startWidth + (ev.clientX - startX)));
        latestWidth = next;
        setSidebarWidth(next);
      };

      const onUp = () => {
        setIsResizingSidebar(false);
        try {
          localStorage.setItem('kerno_sidebar_width', String(Math.round(latestWidth)));
        } catch {
          // ignore storage errors
        }
        window.dispatchEvent(new Event('resize'));
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [sidebarWidth]
  );

  // Ensure Excalidraw and maxGraph recalibrate viewport bounds when toggling full-screen mode
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return () => cancelAnimationFrame(raf);
  }, [isFullScreen, activeNoteId]);

  // Close compact category/tags popover on outside click
  useEffect(() => {
    if (!showMetaPopover) return;
    const onPointerDown = (e: PointerEvent) => {
      if (metaPopoverRef.current && !metaPopoverRef.current.contains(e.target as Node)) {
        setShowMetaPopover(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [showMetaPopover]);

  // Close top bar & document Options / Profile menus on outside click or Escape
  useEffect(() => {
    if (!showOptionsMenu && !showProfileMenu && !showDocMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (optionsMenuRef.current && !optionsMenuRef.current.contains(target)) {
        setShowOptionsMenu(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setShowProfileMenu(false);
      }
      const insideDocMenu =
        (docMenuRef.current && docMenuRef.current.contains(target)) ||
        (mobileDocMenuRef.current && mobileDocMenuRef.current.contains(target));
      if (!insideDocMenu) {
        setShowDocMenu(false);
        setConfirmingDelete(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowOptionsMenu(false);
        setShowProfileMenu(false);
        setShowDocMenu(false);
        setConfirmingDelete(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showOptionsMenu, showProfileMenu, showDocMenu]);

  const updateNoteFontSize = (next: number) => {
    const clamped = Math.max(12, Math.min(28, Math.round(next)));
    setNoteFontSize(clamped);
    try {
      localStorage.setItem('kerno_note_font_size', String(clamped));
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    setShowDocMenu(false);
    setConfirmingDelete(false);
  }, [activeNoteId]);

  if (shareToken) {
    return (
      <SharedNoteView
        token={shareToken}
        onExit={() => {
          window.history.pushState({}, '', '/');
          setShareToken(null);
        }}
      />
    );
  }

  if (!authChecked) {
    return (
      <div className="h-[100dvh] flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-500 safe-top">
        <div className="flex items-center gap-3">
          <ConceptMark className="w-7 h-7 animate-pulse" />
          <span className="text-sm font-medium">Loading Concept…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        needsAdminSetup={needsAdminSetup}
        onAdminSetupComplete={() => setNeedsAdminSetup(false)}
        onAuthenticated={async (loggedInUser) => {
          setUser(loggedInUser);
          localStorage.setItem('kerno_last_user', JSON.stringify(loggedInUser));
          await fetchSnapshot(loggedInUser.id);
        }}
      />
    );
  }

  const wsCategories = categories.filter((c) => c.workspaceId === activeWorkspaceId);
  const wsTags = tags.filter((t) => t.workspaceId === activeWorkspaceId);
  const activeCategory = wsCategories.find((c) => c.id === activeNote?.categoryId) || null;

  const activeWsNotes = notes.filter((n) => n.workspaceId === activeWorkspaceId);
  const activeWsFolders = folders.filter((f) => f.workspaceId === activeWorkspaceId);
  const isMobileFixedDoc =
    mobileView === 'doc' &&
    Boolean(activeNote) &&
    (activeNote!.type === 'canvas' || activeNote!.type === 'diagram' || isEditing);

  return (
    <div className="h-[100dvh] flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Top Bar: Mobile shows only app icon & name (no drawer/options/profile); Desktop unchanged */}
      {!isFullScreen && (
        <header className="relative safe-pt-header border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shrink-0 z-40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <ConceptMark className="w-6 h-6 md:w-7 md:h-7" />
              <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">Concept</span>
            </div>

            {activeWorkspace && (
              <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate pl-2 border-l border-slate-200 dark:border-slate-800">
                <span className="truncate max-w-[160px]">{activeWorkspace.name}</span>
                {activeNote && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[220px]">
                      {activeNote.title}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {activeWorkspace && (
            <div className="md:hidden flex items-center gap-1.5 min-w-0 max-w-[52%] shrink">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeWorkspace.color || '#2563EB' }}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                {activeWorkspace.name}
              </span>
            </div>
          )}

          <div className="hidden md:flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />

            {/* Combined Options Menu: Tags, Links, Admin, Theme Switch */}
            <div className="relative" ref={optionsMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  setShowOptionsMenu((v) => !v);
                }}
                aria-haspopup="menu"
                aria-expanded={showOptionsMenu}
                aria-label="Workspace options"
                title="Options"
                className={`inline-flex items-center justify-center rounded-lg border w-8 h-8 transition-colors ${
                  showOptionsMenu
                    ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              {showOptionsMenu && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl py-1.5 z-50 text-xs"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowOptionsMenu(false);
                      setShowTagsModal(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Hash className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Tags &amp; Categories</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowOptionsMenu(false);
                      setShowShareModal('all');
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Links</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowOptionsMenu(false);
                      setIsVisualFullScreen(false);
                      setShowMigrationPage(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FolderInput className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Migrate Data</span>
                  </button>

                  {user.isLocalAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowOptionsMenu(false);
                        setShowAdminModal(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>Admin</span>
                    </button>
                  )}

                  <div className="my-1.5 border-t border-slate-200 dark:border-slate-800" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setDarkMode((d) => !d)}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2.5">
                      {darkMode ? (
                        <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <Moon className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span>Dark Mode</span>
                    </span>
                    <span
                      className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                        darkMode ? 'bg-blue-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Profile Menu: Change Profile, Change Password, Logout */}
            <div className="relative pl-2 border-l border-slate-200 dark:border-slate-800" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setShowOptionsMenu(false);
                  setShowProfileMenu((v) => !v);
                }}
                aria-haspopup="menu"
                aria-expanded={showProfileMenu}
                aria-label="Open profile menu"
                className={`inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs transition-colors ${
                  showProfileMenu
                    ? 'bg-slate-100 dark:bg-slate-800'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="w-7 h-7 rounded-full bg-blue-600 text-white font-semibold text-[11px] flex items-center justify-center shrink-0">
                  {getUserInitials(user.displayName, user.username)}
                </span>
                <span className="hidden sm:inline font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap max-w-[140px] truncate">
                  {user.displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {showProfileMenu && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl py-1.5 z-50 text-xs"
                >
                  <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 mb-1">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {user.displayName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      @{user.username} · {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowProfileMenu(false);
                      setProfileModalTab('profile');
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <UserCog className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Change Profile</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowProfileMenu(false);
                      setProfileModalTab('password');
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Change Password</span>
                  </button>

                  <div className="my-1.5 border-t border-slate-200 dark:border-slate-800" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowProfileMenu(false);
                      void handleLogout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>Log out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex relative">
        {/* Desktop Sidebar with draggable resize handle (hidden in full-screen mode) */}
        {!isFullScreen && (
          <>
            <aside
              style={{ width: `${sidebarWidth}px` }}
              className={`hidden md:block shrink-0 h-full ${isResizingSidebar ? 'select-none' : ''}`}
            >
              <SidebarTree
                workspaces={workspaces}
                activeWorkspaceId={activeWorkspaceId}
                folders={folders}
                notes={notes}
                categories={categories}
                activeNoteId={activeNoteId}
                canEdit={canEditWorkspace}
                canCreateWorkspace={user.role === 'admin' || user.permissions.canCreateWorkspace}
                onSelectWorkspace={handleSelectWorkspace}
                onCreateWorkspace={handleCreateWorkspace}
                onDeleteWorkspace={(wsId) =>
                  setWorkspaceToDelete(workspaces.find((w) => w.id === wsId) || null)
                }
                onSelectNote={selectNote}
                onCreateFolder={handleCreateFolder}
                onRenameFolder={handleRenameFolder}
                onDeleteFolder={handleDeleteFolder}
                onMoveFolder={handleMoveFolder}
                onCreateNote={(type, folderId) => handleCreateNote(type, folderId)}
                onRenameNote={(noteId, title) => scheduleNoteSave(noteId, { title })}
                onMoveNote={handleMoveNote}
                onDeleteNote={handleDeleteNote}
                onBulkMove={handleBulkMove}
                onBulkDelete={handleBulkDelete}
                onOpenImport={() => setShowImportModal(true)}
              />
            </aside>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize left explorer pane"
              aria-valuemin={200}
              aria-valuemax={520}
              aria-valuenow={Math.round(sidebarWidth)}
              tabIndex={0}
              onPointerDown={startSidebarResize}
              onDoubleClick={() => {
                setSidebarWidth(288);
                try {
                  localStorage.setItem('kerno_sidebar_width', '288');
                } catch {
                  // ignore storage errors
                }
                window.dispatchEvent(new Event('resize'));
              }}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                const delta = e.key === 'ArrowRight' ? 16 : -16;
                setSidebarWidth((prev) => {
                  const next = Math.max(200, Math.min(520, prev + delta));
                  try {
                    localStorage.setItem('kerno_sidebar_width', String(next));
                  } catch {
                    // ignore storage errors
                  }
                  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
                  return next;
                });
              }}
              title="Drag to resize pane (double-click to reset)"
              className="hidden md:flex shrink-0 w-1.5 -mx-[3px] z-20 cursor-col-resize touch-none items-center justify-center group focus:outline-none"
            >
              <div
                className={`w-px h-full transition-colors ${
                  isResizingSidebar
                    ? 'bg-blue-500 w-0.5'
                    : 'bg-transparent group-hover:bg-blue-500/70 group-focus-visible:bg-blue-500'
                }`}
              />
            </div>
          </>
        )}

        {/* Slide-Over Explorer Drawer (desktop full-screen mode only; no drawer on mobile) */}
        {explorerDrawerOpen && isFullScreen && (
          <div className="hidden md:flex fixed inset-0 z-50">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-sm"
              onClick={() => setExplorerDrawerOpen(false)}
            />
            <div className="relative w-80 max-w-[85vw] h-full z-10 flex flex-col bg-white dark:bg-slate-900 shadow-2xl">
              <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ConceptMark className="w-5 h-5 shrink-0" />
                  <span className="font-display font-bold text-sm truncate">Concept Explorer</span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setExplorerDrawerOpen(false);
                      setShowTagsModal(true);
                    }}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Manage Categories & Tags"
                  >
                    <Hash className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExplorerDrawerOpen(false);
                      setShowShareModal('all');
                    }}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Manage Shared Links"
                  >
                    <Link2 className="w-4 h-4" />
                  </button>
                  {user.isLocalAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setExplorerDrawerOpen(false);
                        setShowAdminModal(true);
                      }}
                      className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Admin Dashboard"
                    >
                      <Shield className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Sign out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExplorerDrawerOpen(false)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label="Close explorer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0">
                <SidebarTree
                  workspaces={workspaces}
                  activeWorkspaceId={activeWorkspaceId}
                  folders={folders}
                  notes={notes}
                  categories={categories}
                  activeNoteId={activeNoteId}
                  canEdit={canEditWorkspace}
                  canCreateWorkspace={user.role === 'admin' || user.permissions.canCreateWorkspace}
                  onSelectWorkspace={handleSelectWorkspace}
                  onCreateWorkspace={handleCreateWorkspace}
                  onDeleteWorkspace={(wsId) => {
                    setExplorerDrawerOpen(false);
                    setWorkspaceToDelete(workspaces.find((w) => w.id === wsId) || null);
                  }}
                  onSelectNote={selectNote}
                  onCreateFolder={handleCreateFolder}
                  onRenameFolder={handleRenameFolder}
                  onDeleteFolder={handleDeleteFolder}
                  onMoveFolder={handleMoveFolder}
                  onCreateNote={(type, folderId) => handleCreateNote(type, folderId)}
                  onRenameNote={(noteId, title) => scheduleNoteSave(noteId, { title })}
                  onMoveNote={handleMoveNote}
                  onDeleteNote={handleDeleteNote}
                  onBulkMove={handleBulkMove}
                  onBulkDelete={handleBulkDelete}
                  onOpenImport={() => {
                    setExplorerDrawerOpen(false);
                    setShowImportModal(true);
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Mobile Full-Screen Single-Scroll Container (zero nested scroll) */}
        <div
          className={`md:hidden flex-1 min-w-0 min-h-0 flex flex-col bg-white dark:bg-slate-950 ${
            isMobileFixedDoc ? 'overflow-hidden' : 'overflow-y-auto overscroll-contain'
          } ${isFullScreen ? 'pb-0' : 'pb-20'}`}
        >
          {mobileView === 'explorer' && (
            <SidebarTree
              embedded
              hideWorkspaceBar
              workspaces={workspaces}
              activeWorkspaceId={activeWorkspaceId}
              folders={folders}
              notes={notes}
              categories={categories}
              activeNoteId={activeNoteId}
              canEdit={canEditWorkspace}
              canCreateWorkspace={user.role === 'admin' || user.permissions.canCreateWorkspace}
              onSelectWorkspace={handleSelectWorkspace}
              onCreateWorkspace={handleCreateWorkspace}
              onDeleteWorkspace={(wsId) =>
                setWorkspaceToDelete(workspaces.find((w) => w.id === wsId) || null)
              }
              onSelectNote={selectNote}
              onCreateFolder={handleCreateFolder}
              onRenameFolder={handleRenameFolder}
              onDeleteFolder={handleDeleteFolder}
              onMoveFolder={handleMoveFolder}
              onCreateNote={(type, folderId) => handleCreateNote(type, folderId)}
              onRenameNote={(noteId, title) => scheduleNoteSave(noteId, { title })}
              onMoveNote={handleMoveNote}
              onDeleteNote={handleDeleteNote}
              onBulkMove={handleBulkMove}
              onBulkDelete={handleBulkDelete}
              onOpenImport={() => setShowImportModal(true)}
            />
          )}

          {mobileView === 'notes' && (
            <MobileNotesView
              workspaceName={activeWorkspace?.name || 'Workspace'}
              notes={activeWsNotes}
              folders={activeWsFolders}
              categories={wsCategories}
              activeNoteId={activeNoteId}
              canEdit={canEditWorkspace}
              onSelectNote={selectNote}
              onCreateNote={() => void handleCreateNote('note', null)}
            />
          )}

          {mobileView === 'workspaces' && (
            <MobileWorkspacesView
              workspaces={workspaces}
              activeWorkspaceId={activeWorkspaceId}
              folders={folders}
              notes={notes}
              canCreateWorkspace={user.role === 'admin' || user.permissions.canCreateWorkspace}
              canEdit={canEditWorkspace}
              onSelectWorkspace={(wsId) => {
                handleSelectWorkspace(wsId);
                setMobileView('notes');
              }}
              onCreateWorkspace={(name, color) => {
                void handleCreateWorkspace(name, color);
                setMobileView('notes');
              }}
              onDeleteWorkspace={(wsId) =>
                setWorkspaceToDelete(workspaces.find((w) => w.id === wsId) || null)
              }
            />
          )}

          {mobileView === 'profile' && (
            <>
              {mobileProfileSubView === null && (
                <MobileProfileView
                  user={user}
                  darkMode={darkMode}
                  onToggleDarkMode={() => setDarkMode((d) => !d)}
                  onOpenChangeProfile={() => setMobileProfileSubView('change-profile')}
                  onOpenChangePassword={() => setMobileProfileSubView('change-password')}
                  onOpenTags={() => setMobileProfileSubView('tags')}
                  onOpenLinks={() => setMobileProfileSubView('links')}
                  onOpenMigrate={() => setMobileProfileSubView('migrate')}
                  onOpenAdmin={() => setMobileProfileSubView('admin')}
                  onLogout={() => void handleLogout()}
                />
              )}

              {mobileProfileSubView === 'change-profile' && (
                <ProfileModal
                  embedded
                  lockedTab="profile"
                  user={user}
                  onUserUpdated={(updatedUser) => {
                    setUser(updatedUser);
                    try {
                      localStorage.setItem('kerno_last_user', JSON.stringify(updatedUser));
                    } catch {
                      // ignore storage errors
                    }
                    showNotification('Profile updated');
                  }}
                  onClose={() => setMobileProfileSubView(null)}
                />
              )}

              {mobileProfileSubView === 'change-password' && (
                <ProfileModal
                  embedded
                  lockedTab="password"
                  user={user}
                  onUserUpdated={(updatedUser) => {
                    setUser(updatedUser);
                    try {
                      localStorage.setItem('kerno_last_user', JSON.stringify(updatedUser));
                    } catch {
                      // ignore storage errors
                    }
                    showNotification('Profile updated');
                  }}
                  onClose={() => setMobileProfileSubView(null)}
                />
              )}

              {mobileProfileSubView === 'tags' && activeWorkspaceId && (
                <TagsCategoriesModal
                  embedded
                  workspaceId={activeWorkspaceId}
                  categories={categories}
                  tags={tags}
                  canManage={user.role === 'admin' || (user.role !== 'viewer' && user.permissions.canManageTags)}
                  onCreateCategory={handleCreateCategory}
                  onDeleteCategory={handleDeleteCategory}
                  onCreateTag={handleCreateTag}
                  onRenameTag={handleRenameTag}
                  onDeleteTag={handleDeleteTag}
                  onClose={() => setMobileProfileSubView(null)}
                />
              )}

              {mobileProfileSubView === 'links' && (
                <ShareModal
                  embedded
                  note={null}
                  canSharePublic={user.role === 'admin' || user.permissions.canSharePublic}
                  onClose={() => setMobileProfileSubView(null)}
                />
              )}

              {mobileProfileSubView === 'migrate' && (
                <MigrationPage
                  embedded
                  user={user}
                  workspaces={workspaces}
                  activeWorkspaceId={activeWorkspaceId}
                  onClose={() => setMobileProfileSubView(null)}
                  onMigrationComplete={async ({ workspaceId, firstNoteId, openWorkspace }) => {
                    if (openWorkspace) {
                      setActiveWorkspaceId(workspaceId);
                      setActiveNoteId(firstNoteId);
                      setIsEditing(false);
                      setIsVisualFullScreen(false);
                      setMobileProfileSubView(null);
                      setMobileView(firstNoteId ? 'doc' : 'notes');
                      return;
                    }
                    await fetchSnapshot(user.id);
                    showNotification('Migration completed');
                  }}
                />
              )}

              {mobileProfileSubView === 'admin' && user.isLocalAdmin && (
                <AdminDashboard
                  embedded
                  currentUser={user}
                  onClose={() => setMobileProfileSubView(null)}
                />
              )}
            </>
          )}

          {mobileView === 'doc' && (
            !activeNote ? (
              <div className="flex-1 flex items-center justify-center p-6 text-center">
                <div className="max-w-xs space-y-4">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    No item selected
                  </p>
                  <button
                    type="button"
                    onClick={() => setMobileView('notes')}
                    className="rounded-xl bg-blue-600 text-white px-5 min-h-[44px] text-sm font-medium"
                  >
                    Browse Notes
                  </button>
                </div>
              </div>
            ) : (
              <div className={isMobileFixedDoc ? 'flex-1 min-h-0 flex flex-col' : 'w-full'}>
                {/* Mobile Document Header */}
                <div
                  className={`sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 px-3 py-2.5 flex items-center gap-2 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md ${
                    isFullScreen ? 'safe-doc-header-fs' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setShowDocMenu(false);
                      setConfirmingDelete(false);
                      if (isEditing && activeNote.type === 'note') {
                        setIsEditing(false);
                        return;
                      }
                      setIsVisualFullScreen(false);
                      setMobileView(mobileDocReturnView);
                    }}
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 w-10 h-10 text-slate-700 dark:text-slate-200 shrink-0"
                    aria-label={isEditing && activeNote.type === 'note' ? 'Back to preview' : 'Back'}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <input
                        type="text"
                        value={activeNote.title}
                        onChange={(e) => scheduleNoteSave(activeNote.id, { title: e.target.value })}
                        className="w-full font-display text-sm font-bold text-slate-900 dark:text-white bg-transparent border-b border-blue-500 focus:outline-none py-0.5"
                        aria-label="Document title"
                      />
                    ) : (
                      <h1 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {activeNote.title}
                      </h1>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate capitalize">
                      {activeNote.type} · {isEditing ? 'Editing' : 'Preview'}
                    </p>
                  </div>

                  {(activeNote.type === 'canvas' || activeNote.type === 'diagram') && (
                    <button
                      type="button"
                      onClick={() => setIsVisualFullScreen((v) => !v)}
                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 w-10 h-10 text-slate-700 dark:text-slate-200 shrink-0"
                      aria-label={isVisualFullScreen ? 'Exit full screen' : 'Full screen'}
                    >
                      {isVisualFullScreen ? (
                        <Minimize2 className="w-4 h-4" />
                      ) : (
                        <Maximize2 className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  <div className="relative shrink-0" ref={mobileDocMenuRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingDelete(false);
                        setShowDocMenu((v) => !v);
                      }}
                      className={`inline-flex items-center justify-center rounded-lg border w-10 h-10 ${
                        showDocMenu
                          ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                      aria-label="Document options"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {showDocMenu && (
                      <div
                        role="menu"
                        className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl py-1.5 z-50 text-xs"
                      >
                        {canEditWorkspace && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowDocMenu(false);
                              setIsEditing((v) => !v);
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-slate-800 dark:text-slate-100 font-medium"
                          >
                            {isEditing ? (
                              <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            ) : (
                              <PenLine className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            )}
                            <span>{isEditing ? 'Done (Preview)' : 'Edit'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowDocMenu(false);
                            setShowPropertiesModal(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-slate-700 dark:text-slate-200"
                        >
                          <Info className="w-4 h-4 text-slate-400 shrink-0" />
                          <span>Info</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowDocMenu(false);
                            setShowShareModal('active');
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-slate-700 dark:text-slate-200"
                        >
                          <Share2 className="w-4 h-4 text-slate-400 shrink-0" />
                          <span>Share</span>
                        </button>
                        {canEditWorkspace && (
                          <>
                            <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                            {confirmingDelete ? (
                              <div className="px-3.5 py-2 space-y-2">
                                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                  Delete this {activeNote.type}?
                                </p>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmingDelete(false)}
                                    className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const id = activeNote.id;
                                      setShowDocMenu(false);
                                      setConfirmingDelete(false);
                                      setIsVisualFullScreen(false);
                                      void handleDeleteNote(id);
                                    }}
                                    className="flex-1 px-2.5 py-2 rounded-lg bg-red-600 text-white font-medium"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => setConfirmingDelete(true)}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-red-600 dark:text-red-400"
                              >
                                <Trash2 className="w-4 h-4 shrink-0" />
                                <span>Delete</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Mobile Active Content */}
                <div className={isMobileFixedDoc ? 'flex-1 min-h-0' : 'w-full'}>
                  {activeNote.type === 'canvas' ? (
                    <SketchCanvas
                      key={`m-${activeNote.id}`}
                      content={activeNote.content}
                      isEditing={isEditing}
                      darkMode={darkMode}
                      onChangeContent={(content) => scheduleNoteSave(activeNote.id, { content })}
                    />
                  ) : activeNote.type === 'diagram' ? (
                    <DiagramEditor
                      key={`m-${activeNote.id}`}
                      content={activeNote.content}
                      isEditing={isEditing}
                      darkMode={darkMode}
                      onChangeContent={(content) => scheduleNoteSave(activeNote.id, { content })}
                      onRequestEdit={canEditWorkspace ? () => setIsEditing(true) : undefined}
                    />
                  ) : (
                    <MarkdownEditor
                      note={activeNote}
                      allNotes={activeWsNotes}
                      isEditing={isEditing}
                      fontSize={noteFontSize}
                      naturalScroll={!isEditing}
                      onChangeContent={(content) => scheduleNoteSave(activeNote.id, { content })}
                      onNavigateNote={selectNote}
                      onCreateLinkedNote={(title) => handleCreateNote('note', activeNote.folderId, title)}
                    />
                  )}
                </div>
              </div>
            )
          )}
        </div>

        {/* Desktop Active Item Viewport */}
        <main className="hidden md:flex flex-1 min-w-0 flex-col bg-white dark:bg-slate-950">
          {showMigrationPage ? (
            <MigrationPage
              user={user}
              workspaces={workspaces}
              activeWorkspaceId={activeWorkspaceId}
              onClose={() => setShowMigrationPage(false)}
              onMigrationComplete={async ({ workspaceId, firstNoteId, openWorkspace }) => {
                if (openWorkspace) {
                  setActiveWorkspaceId(workspaceId);
                  setActiveNoteId(firstNoteId);
                  setIsEditing(false);
                  setIsVisualFullScreen(false);
                  setShowMigrationPage(false);
                  return;
                }
                await fetchSnapshot(user.id);
                showNotification('Migration completed');
              }}
            />
          ) : !activeNote ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center">
              <div className="max-w-sm space-y-4">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Select or create an item
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Create a Markdown note, hand-drawn Sketch canvas, or structured Diagram from the explorer.
                </p>
                {canEditWorkspace && (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCreateNote('note', null)}
                      className="rounded-lg bg-blue-600 text-white px-4 py-2 text-xs font-medium hover:bg-blue-700"
                    >
                      New Note
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateNote('canvas', null)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium"
                    >
                      New Canvas
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateNote('diagram', null)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium"
                    >
                      New Diagram
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {isFullScreen ? (
                /* Ultra-Compact Full-Screen Bar for Canvas & Diagram (Preview & Edit modes) */
                <div className="relative h-10 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 sm:px-3.5 flex items-center justify-between gap-2 z-40">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setExplorerDrawerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      title="Open Explorer & Workspaces"
                    >
                      <PanelLeft className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Explorer</span>
                    </button>

                    <ConceptMark className="w-4 h-4 shrink-0 hidden sm:block" />

                    {isEditing ? (
                      <input
                        type="text"
                        value={activeNote.title}
                        onChange={(e) => scheduleNoteSave(activeNote.id, { title: e.target.value })}
                        className="min-w-0 flex-1 max-w-xs sm:max-w-sm font-display text-sm font-bold text-slate-900 dark:text-white bg-transparent border-b border-transparent focus:border-blue-500 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none px-1 py-0.5 truncate"
                        aria-label="Document title"
                      />
                    ) : (
                      <h1 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {activeNote.title}
                      </h1>
                    )}

                    <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium capitalize">
                        {activeNote.type} · {isEditing ? 'Edit' : 'Preview'}
                      </span>
                      {activeCategory && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: activeCategory.color }} />
                          {activeCategory.name}
                        </span>
                      )}
                      {activeNote.tags.length > 0 && (
                        <span className="font-mono text-[10px] truncate max-w-[160px]">
                          {activeNote.tags.map((t) => `#${t}`).join(' ')}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isEditing && canEditWorkspace && (
                      <div className="relative" ref={metaPopoverRef}>
                        <button
                          type="button"
                          onClick={() => setShowMetaPopover((v) => !v)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            showMetaPopover
                              ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                          title="Category & Tags"
                        >
                          <TagIcon className="w-3.5 h-3.5" />
                          <span className="hidden lg:inline">Tags</span>
                        </button>

                        {showMetaPopover && (
                          <div className="absolute right-0 top-full mt-1.5 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 space-y-3 z-50">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                                Category
                              </label>
                              <select
                                value={activeNote.categoryId || ''}
                                onChange={(e) =>
                                  scheduleNoteSave(activeNote.id, { categoryId: e.target.value || null })
                                }
                                aria-label="Category"
                                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                              >
                                <option value="">No category</option>
                                {wsCategories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                  Tags
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowMetaPopover(false);
                                    setShowTagsModal(true);
                                  }}
                                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                                >
                                  Manage
                                </button>
                              </div>
                              <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
                                {wsTags.length === 0 ? (
                                  <span className="text-[11px] text-slate-400">No tags yet</span>
                                ) : (
                                  wsTags.map((tag) => {
                                    const selected = activeNote.tags.includes(tag.name);
                                    return (
                                      <button
                                        key={tag.id}
                                        type="button"
                                        onClick={() => {
                                          const next = selected
                                            ? activeNote.tags.filter((x) => x !== tag.name)
                                            : [...activeNote.tags, tag.name];
                                          scheduleNoteSave(activeNote.id, { tags: next });
                                        }}
                                        className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors ${
                                          selected
                                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                            : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                      >
                                        #{tag.name}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {activeNote.type === 'note' && (
                      <div className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 h-7 text-xs">
                        <Type className="w-3 h-3 text-slate-400 shrink-0 ml-0.5 hidden sm:block" />
                        <button
                          type="button"
                          onClick={() => updateNoteFontSize(noteFontSize - 1)}
                          disabled={noteFontSize <= 12}
                          className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 text-slate-600 dark:text-slate-300"
                          title="Decrease text size"
                          aria-label="Decrease text size"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-8 text-center font-mono text-[10px] tabular-nums text-slate-700 dark:text-slate-200">
                          {noteFontSize}px
                        </span>
                        <button
                          type="button"
                          onClick={() => updateNoteFontSize(noteFontSize + 1)}
                          disabled={noteFontSize >= 28}
                          className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 text-slate-600 dark:text-slate-300"
                          title="Increase text size"
                          aria-label="Increase text size"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        {noteFontSize !== 16 && (
                          <button
                            type="button"
                            onClick={() => updateNoteFontSize(16)}
                            className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                            title="Reset text size to 16px"
                            aria-label="Reset text size"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowMetaPopover(false);
                        setShowDocMenu(false);
                        setIsVisualFullScreen(false);
                      }}
                      className="inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 w-7 h-7 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Exit full screen"
                      aria-label="Exit full screen"
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                    </button>

                    <div className="relative" ref={docMenuRef}>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMetaPopover(false);
                          setConfirmingDelete(false);
                          setShowDocMenu((v) => !v);
                        }}
                        aria-haspopup="menu"
                        aria-expanded={showDocMenu}
                        aria-label="Document options"
                        title="Options"
                        className={`inline-flex items-center justify-center rounded-md border w-7 h-7 transition-colors ${
                          showDocMenu
                            ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {showDocMenu && (
                        <div
                          role="menu"
                          className="absolute right-0 top-full mt-1.5 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl py-1.5 z-50 text-xs"
                        >
                          {canEditWorkspace && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setShowDocMenu(false);
                                setShowMetaPopover(false);
                                setIsEditing((v) => !v);
                              }}
                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {isEditing ? (
                                <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                              ) : (
                                <PenLine className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                              )}
                              <span>{isEditing ? 'Done (Preview)' : 'Edit'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowDocMenu(false);
                              setShowPropertiesModal(true);
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Info className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>Info</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowDocMenu(false);
                              setShowShareModal('active');
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Share2 className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>Share</span>
                          </button>

                          {canEditWorkspace && (
                            <>
                              <div className="my-1.5 border-t border-slate-200 dark:border-slate-800" />
                              {confirmingDelete ? (
                                <div className="px-3.5 py-2 space-y-2">
                                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                    Delete this {activeNote.type}?
                                  </p>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setConfirmingDelete(false)}
                                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const id = activeNote.id;
                                        setShowDocMenu(false);
                                        setConfirmingDelete(false);
                                        setIsVisualFullScreen(false);
                                        void handleDeleteNote(id);
                                      }}
                                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => setConfirmingDelete(true)}
                                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                                >
                                  <Trash2 className="w-4 h-4 shrink-0" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* Standard Document Sub-Header (Title, Metadata, Single Options Menu) */
                <div className="relative z-30 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900/70">
                  <div className="min-w-0 flex-1 space-y-1">
                    {isEditing ? (
                      <input
                        type="text"
                        value={activeNote.title}
                        onChange={(e) => scheduleNoteSave(activeNote.id, { title: e.target.value })}
                        className="w-full font-display text-lg font-bold text-slate-900 dark:text-white bg-transparent border-b border-blue-500 focus:outline-none pb-0.5"
                      />
                    ) : (
                      <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                        {activeNote.title}
                      </h1>
                    )}

                    {/* Clean clickable metadata row (opens Properties & Metadata) */}
                    <button
                      type="button"
                      onClick={() => setShowPropertiesModal(true)}
                      className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors text-left"
                      title="View properties & metadata"
                    >
                      <span className="capitalize">{activeNote.type}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        Updated {new Date(activeNote.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {activeCategory && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: activeCategory.color }} />
                            {activeCategory.name}
                          </span>
                        </>
                      )}
                      {activeNote.tags.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px]">
                            {activeNote.tags.map((t) => `#${t}`).join(' ')}
                          </span>
                        </>
                      )}
                    </button>

                    {/* Category & Tags assignment controls in Edit mode */}
                    {isEditing && (
                      <div className="pt-2 flex flex-wrap items-center gap-2 text-xs">
                        <select
                          value={activeNote.categoryId || ''}
                          onChange={(e) =>
                            scheduleNoteSave(activeNote.id, { categoryId: e.target.value || null })
                          }
                          aria-label="Category"
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                        >
                          <option value="">No category</option>
                          {wsCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>

                        <div className="flex flex-wrap items-center gap-1">
                          {wsTags.map((tag) => {
                            const selected = activeNote.tags.includes(tag.name);
                            return (
                              <button
                                key={tag.id}
                                type="button"
                                onClick={() => {
                                  const next = selected
                                    ? activeNote.tags.filter((x) => x !== tag.name)
                                    : [...activeNote.tags, tag.name];
                                  scheduleNoteSave(activeNote.id, { tags: next });
                                }}
                                className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors ${
                                  selected
                                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                #{tag.name}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => setShowTagsModal(true)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            <TagIcon className="w-3 h-3" />
                            <span>Manage</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Text size (notes), Full screen, and Document Options Menu */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeNote.type === 'note' && (
                      <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 h-9 text-xs">
                        <Type className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-0.5 hidden sm:block" />
                        <button
                          type="button"
                          onClick={() => updateNoteFontSize(noteFontSize - 1)}
                          disabled={noteFontSize <= 12}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 text-slate-600 dark:text-slate-300"
                          title="Decrease text size"
                          aria-label="Decrease text size"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200">
                          {noteFontSize}px
                        </span>
                        <button
                          type="button"
                          onClick={() => updateNoteFontSize(noteFontSize + 1)}
                          disabled={noteFontSize >= 28}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 text-slate-600 dark:text-slate-300"
                          title="Increase text size"
                          aria-label="Increase text size"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        {noteFontSize !== 16 && (
                          <button
                            type="button"
                            onClick={() => updateNoteFontSize(16)}
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                            title="Reset text size to 16px"
                            aria-label="Reset text size"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowDocMenu(false);
                        setIsVisualFullScreen(true);
                      }}
                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 w-9 h-9 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Open in full screen"
                      aria-label="Open in full screen"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>

                    <div className="relative shrink-0" ref={docMenuRef}>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingDelete(false);
                          setShowDocMenu((v) => !v);
                        }}
                        aria-haspopup="menu"
                        aria-expanded={showDocMenu}
                        aria-label="Document options"
                        title="Options"
                        className={`inline-flex items-center justify-center rounded-lg border w-9 h-9 transition-colors ${
                          showDocMenu
                            ? 'border-blue-500/50 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {showDocMenu && (
                        <div
                          role="menu"
                          className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl py-1.5 z-50 text-xs"
                        >
                          {canEditWorkspace && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setShowDocMenu(false);
                                setIsEditing((v) => !v);
                              }}
                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {isEditing ? (
                                <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                              ) : (
                                <PenLine className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                              )}
                              <span>{isEditing ? 'Done (Preview)' : 'Edit'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowDocMenu(false);
                              setShowPropertiesModal(true);
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Info className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>Info</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowDocMenu(false);
                              setShowShareModal('active');
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Share2 className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>Share</span>
                          </button>

                          {canEditWorkspace && (
                            <>
                              <div className="my-1.5 border-t border-slate-200 dark:border-slate-800" />
                              {confirmingDelete ? (
                                <div className="px-3.5 py-2 space-y-2">
                                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                    Delete this {activeNote.type}?
                                  </p>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setConfirmingDelete(false)}
                                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const id = activeNote.id;
                                        setShowDocMenu(false);
                                        setConfirmingDelete(false);
                                        void handleDeleteNote(id);
                                      }}
                                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => setConfirmingDelete(true)}
                                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                                >
                                  <Trash2 className="w-4 h-4 shrink-0" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Editor / Preview Canvas */}
              <div className="relative z-0 flex-1 min-h-0">
                {activeNote.type === 'canvas' ? (
                  <SketchCanvas
                    key={activeNote.id}
                    content={activeNote.content}
                    isEditing={isEditing}
                    darkMode={darkMode}
                    onChangeContent={(content) => scheduleNoteSave(activeNote.id, { content })}
                  />
                ) : activeNote.type === 'diagram' ? (
                  <DiagramEditor
                    key={activeNote.id}
                    content={activeNote.content}
                    isEditing={isEditing}
                    darkMode={darkMode}
                    onChangeContent={(content) => scheduleNoteSave(activeNote.id, { content })}
                    onRequestEdit={canEditWorkspace ? () => setIsEditing(true) : undefined}
                  />
                ) : (
                  <MarkdownEditor
                    note={activeNote}
                    allNotes={notes.filter((n) => n.workspaceId === activeWorkspaceId)}
                    isEditing={isEditing}
                    fontSize={noteFontSize}
                    onChangeContent={(content) => scheduleNoteSave(activeNote.id, { content })}
                    onNavigateNote={selectNote}
                    onCreateLinkedNote={(title) => handleCreateNote('note', activeNote.folderId, title)}
                  />
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom One-Handed Main Menu: Explorer, Notes, New, Workspaces, Profile */}
      {!isFullScreen && (
        <nav
          aria-label="Mobile main menu"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center px-1"
        >
          <button
            type="button"
            onClick={() => {
              setMobileView('explorer');
              setMobileProfileSubView(null);
            }}
            className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
              mobileView === 'explorer'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <FolderOpen className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Explorer</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileView('notes');
              setMobileProfileSubView(null);
            }}
            className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
              mobileView === 'notes'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <FileText className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Notes</span>
          </button>

          <div className="flex items-center justify-center h-full">
            <button
              type="button"
              onClick={() => setShowMobileCreateSheet(true)}
              aria-label="Create new note, canvas, diagram, or folder"
              className="w-12 h-12 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white shadow-lg shadow-blue-600/25 flex items-center justify-center transition-all"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setMobileView('workspaces');
              setMobileProfileSubView(null);
            }}
            className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
              mobileView === 'workspaces'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Layers className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Workspaces</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileView('profile');
              setMobileProfileSubView(null);
            }}
            className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
              mobileView === 'profile'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <UserIcon className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Profile</span>
          </button>
        </nav>
      )}

      <MobileCreateSheet
        open={showMobileCreateSheet}
        canEdit={canEditWorkspace}
        onClose={() => setShowMobileCreateSheet(false)}
        onCreateItem={(type) => void handleCreateNote(type, null)}
        onCreateFolder={(name) => {
          void handleCreateFolder(null, name);
          setMobileView('explorer');
        }}
        onOpenImport={() => setShowImportModal(true)}
      />

      {/* Auto-save & Sync Notification Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed ${
            isFullScreen ? 'bottom-16 right-4' : 'bottom-20 md:bottom-5 right-4 md:right-5'
          } z-50 flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium shadow-lg border ${
            toast.tone === 'warn'
              ? 'bg-amber-600 text-white border-amber-500'
              : toast.tone === 'info'
              ? 'bg-blue-600 text-white border-blue-500'
              : 'bg-slate-900 dark:bg-slate-800 text-white border-slate-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}

      <OfflineIndicator pendingCount={pendingQueueCount} />

      {/* Modals */}
      {showShareModal && (
        <ShareModal
          note={showShareModal === 'active' ? activeNote : null}
          canSharePublic={user.role === 'admin' || user.permissions.canSharePublic}
          onClose={() => setShowShareModal(null)}
        />
      )}

      {showTagsModal && activeWorkspaceId && (
        <TagsCategoriesModal
          workspaceId={activeWorkspaceId}
          categories={categories}
          tags={tags}
          canManage={user.role === 'admin' || (user.role !== 'viewer' && user.permissions.canManageTags)}
          onCreateCategory={handleCreateCategory}
          onDeleteCategory={handleDeleteCategory}
          onCreateTag={handleCreateTag}
          onRenameTag={handleRenameTag}
          onDeleteTag={handleDeleteTag}
          onClose={() => setShowTagsModal(false)}
        />
      )}

      {showAdminModal && user.isLocalAdmin && (
        <AdminDashboard currentUser={user} onClose={() => setShowAdminModal(false)} />
      )}

      {showImportModal && activeWorkspaceId && (
        <ImportModal
          onClose={() => setShowImportModal(false)}
          onImport={handleImportItem}
        />
      )}

      {profileModalTab && (
        <ProfileModal
          user={user}
          initialTab={profileModalTab}
          onUserUpdated={(updatedUser) => {
            setUser(updatedUser);
            try {
              localStorage.setItem('kerno_last_user', JSON.stringify(updatedUser));
            } catch {
              // ignore storage errors
            }
            showNotification('Profile updated');
          }}
          onClose={() => setProfileModalTab(null)}
        />
      )}

      {showPropertiesModal && activeNote && (
        <ItemPropertiesModal
          note={activeNote}
          workspace={activeWorkspace || undefined}
          folders={folders}
          category={activeCategory || undefined}
          allNotes={notes.filter((n) => n.workspaceId === activeWorkspaceId)}
          onClose={() => setShowPropertiesModal(false)}
        />
      )}

      <DeleteWorkspaceModal
        workspace={workspaceToDelete}
        workspaces={workspaces}
        notes={notes}
        onCancel={() => setWorkspaceToDelete(null)}
        onConfirm={(payload) => void handleConfirmDeleteWorkspace(payload)}
      />
    </div>
  );
}
