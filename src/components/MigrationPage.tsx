import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  History,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { MigrationRecord, MigrationSource, User, Workspace } from '../types';
import {
  parseMigrationFiles,
  type MigrationParseResult,
  type ParsedMigrationPage,
} from '../utils/migrationParsers';

interface MigrationPageProps {
  user: User;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  embedded?: boolean;
  onClose: () => void;
  onMigrationComplete: (result: {
    workspaceId: string;
    firstNoteId: string | null;
    openWorkspace: boolean;
  }) => Promise<void> | void;
}

const WS_COLORS = ['#475569', '#2563EB', '#0D9488', '#D97706', '#DC2626'];

const SOURCE_INFO: Record<
  MigrationSource,
  {
    name: string;
    tagline: string;
    accept: string;
    fileHint: string;
    steps: string[];
    defaultColor: string;
    accentClass: string;
  }
> = {
  notion: {
    name: 'Notion',
    tagline: 'Markdown, CSV databases, HTML & nested ZIP exports',
    accept: '.zip,.md,.markdown,.csv,.html,.htm,.txt',
    fileHint: 'Upload your Notion Export .zip (recommended) or select .md, .csv, and .html files.',
    steps: [
      'In Notion, click ••• on a page or go to Settings → Export.',
      'Choose "Markdown & CSV" (or HTML), enable "Include subpages", then upload the downloaded .zip here.',
    ],
    defaultColor: '#475569',
    accentClass: 'border-slate-900 dark:border-slate-200 bg-slate-900/5 dark:bg-white/5',
  },
  onenote: {
    name: 'OneNote',
    tagline: 'MHTML (.mht), HTML pages, sections & ZIP archives',
    accept: '.zip,.mht,.mhtml,.htm,.html,.txt,.md',
    fileHint: 'Upload a .zip of exported pages or select .mht, .mhtml, .htm, and .html files directly.',
    steps: [
      'In OneNote, use File → Export → Page/Section as Single File Web Page (.mht) or Web Page (.htm/.html).',
      'Upload the exported files directly, or zip your notebook folders together to preserve sections as folders.',
    ],
    defaultColor: '#2563EB',
    accentClass: 'border-blue-600 dark:border-blue-400 bg-blue-50/70 dark:bg-blue-950/30',
  },
};

interface ImportResultSummary {
  workspaceId: string;
  workspaceName: string;
  foldersCreated: number;
  notesImported: number;
  notesSkipped: number;
  firstNoteId: string | null;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatBadge(format: ParsedMigrationPage['format']): string {
  if (format === 'markdown') return 'MD';
  if (format === 'csv') return 'CSV';
  if (format === 'mhtml') return 'MHT';
  if (format === 'html') return 'HTML';
  return 'TXT';
}

function FormatIcon({ format }: { format: ParsedMigrationPage['format'] }) {
  if (format === 'csv') return <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  if (format === 'html' || format === 'mhtml') return <FileCode2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
  return <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
}

export const MigrationPage: React.FC<MigrationPageProps> = ({
  user,
  workspaces,
  activeWorkspaceId,
  embedded = false,
  onClose,
  onMigrationComplete,
}) => {
  const canCreateWorkspace = user.role === 'admin' || user.permissions.canCreateWorkspace;
  const canImport = user.role !== 'viewer';

  const [source, setSource] = useState<MigrationSource>('notion');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [parseResult, setParseResult] = useState<MigrationParseResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewPage, setPreviewPage] = useState<ParsedMigrationPage | null>(null);

  const [targetMode, setTargetMode] = useState<'new' | 'existing'>(
    canCreateWorkspace ? 'new' : 'existing'
  );
  const [targetWorkspaceId, setTargetWorkspaceId] = useState<string>(
    activeWorkspaceId || workspaces[0]?.id || ''
  );
  const [newWorkspaceName, setNewWorkspaceName] = useState<string>('Notion Import');
  const [newWorkspaceColor, setNewWorkspaceColor] = useState<string>(SOURCE_INFO.notion.defaultColor);
  const [preserveFolders, setPreserveFolders] = useState(true);
  const [rootFolderName, setRootFolderName] = useState('');

  const [importSummary, setImportSummary] = useState<ImportResultSummary | null>(null);
  const [history, setHistory] = useState<MigrationRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const info = SOURCE_INFO[source];

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const data = await apiFetch<{ migrations: MigrationRecord[] }>('/api/migrations');
      setHistory(Array.isArray(data.migrations) ? data.migrations : []);
    } catch {
      // Ignore if offline; keep existing list
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, user.id]);

  useEffect(() => {
    if (!targetWorkspaceId && workspaces[0]?.id) {
      setTargetWorkspaceId(activeWorkspaceId || workspaces[0].id);
    }
  }, [activeWorkspaceId, targetWorkspaceId, workspaces]);

  const handleSelectSource = (nextSource: MigrationSource) => {
    setSource(nextSource);
    setParseResult(null);
    setSelectedIds(new Set());
    setPreviewPage(null);
    setError(null);
    setImportSummary(null);
    setNewWorkspaceName(nextSource === 'notion' ? 'Notion Import' : 'OneNote Import');
    setNewWorkspaceColor(SOURCE_INFO[nextSource].defaultColor);
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setError(null);
    setImportSummary(null);
    setPreviewPage(null);
    setParsing(true);
    try {
      const result = await parseMigrationFiles(files, source);
      setParseResult(result);
      setSelectedIds(new Set(result.pages.map((p) => p.id)));
      if (canCreateWorkspace) {
        setNewWorkspaceName(result.suggestedWorkspaceName);
      }
      if (result.pages.length === 0) {
        setError(
          `No supported ${SOURCE_INFO[source].name} documents were found in the uploaded file(s).`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read uploaded files.');
    } finally {
      setParsing(false);
    }
  };

  const selectedPages = useMemo(() => {
    if (!parseResult) return [];
    return parseResult.pages.filter((p) => selectedIds.has(p.id));
  }, [parseResult, selectedIds]);

  const uniqueFolderCount = useMemo(() => {
    if (!preserveFolders) return rootFolderName.trim() ? 1 : 0;
    const set = new Set<string>();
    const root = rootFolderName.trim();
    for (const p of selectedPages) {
      const chain = root ? [root, ...p.folderPath] : p.folderPath;
      let acc = '';
      for (const seg of chain) {
        acc = acc ? `${acc}/${seg.toLowerCase()}` : seg.toLowerCase();
        set.add(acc);
      }
    }
    return set.size;
  }, [preserveFolders, rootFolderName, selectedPages]);

  const toggleAll = () => {
    if (!parseResult) return;
    if (selectedIds.size === parseResult.pages.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(parseResult.pages.map((p) => p.id)));
    }
  };

  const togglePage = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRunMigration = async () => {
    if (!parseResult || selectedPages.length === 0 || importing || !canImport) return;
    if (targetMode === 'existing' && !targetWorkspaceId) {
      setError('Please select a destination workspace.');
      return;
    }
    if (targetMode === 'new' && !newWorkspaceName.trim()) {
      setError('Please enter a name for the new workspace.');
      return;
    }

    setError(null);

    // Split selected pages into safe batches (<= 150 pages and <= 6.5 MB JSON each)
    const MAX_BATCH_NOTES = 150;
    const MAX_BATCH_BYTES = 6.5 * 1024 * 1024;
    const encoder = new TextEncoder();
    const batches: ParsedMigrationPage[][] = [];
    let currentBatch: ParsedMigrationPage[] = [];
    let currentBytes = 0;

    for (const page of selectedPages) {
      const noteBytes = encoder.encode(
        JSON.stringify({
          title: page.title,
          folderPath: page.folderPath,
          content: page.content,
          tags: page.tags,
        })
      ).byteLength;

      if (
        currentBatch.length > 0 &&
        (currentBatch.length >= MAX_BATCH_NOTES || currentBytes + noteBytes > MAX_BATCH_BYTES)
      ) {
        batches.push(currentBatch);
        currentBatch = [];
        currentBytes = 0;
      }
      currentBatch.push(page);
      currentBytes += noteBytes;
    }
    if (currentBatch.length > 0) batches.push(currentBatch);

    setImporting(true);
    setBatchProgress({ current: 1, total: batches.length });

    let resolvedWorkspaceId = targetMode === 'existing' ? targetWorkspaceId : '';
    let resolvedWorkspaceName = targetMode === 'new' ? newWorkspaceName.trim() : '';
    let totalFoldersCreated = 0;
    let totalNotesImported = 0;
    let totalNotesSkipped = 0;
    let firstNoteId: string | null = null;
    let latestMigration: MigrationRecord | null = null;

    try {
      for (let i = 0; i < batches.length; i++) {
        setBatchProgress({ current: i + 1, total: batches.length });
        const batch = batches[i];
        const isFirst = i === 0;

        const appendId: string | undefined = !isFirst && latestMigration ? latestMigration.id : undefined;

        const payload: {
          source: MigrationSource;
          targetMode: 'new' | 'existing';
          targetWorkspaceId?: string;
          newWorkspaceName?: string;
          newWorkspaceColor?: string;
          fileName: string;
          preserveFolders: boolean;
          rootFolderName: string;
          skippedCount: number;
          appendToMigrationId?: string;
          notes: { title: string; folderPath: string[]; content: string; tags: string[] }[];
        } = {
          source,
          targetMode: isFirst ? targetMode : 'existing',
          targetWorkspaceId: isFirst
            ? targetMode === 'existing'
              ? targetWorkspaceId
              : undefined
            : resolvedWorkspaceId,
          newWorkspaceName: isFirst && targetMode === 'new' ? newWorkspaceName.trim() : undefined,
          newWorkspaceColor: isFirst && targetMode === 'new' ? newWorkspaceColor : undefined,
          fileName: parseResult.sourceFileName,
          preserveFolders,
          rootFolderName: rootFolderName.trim(),
          skippedCount: isFirst ? parseResult.skippedFiles.length : 0,
          appendToMigrationId: appendId,
          notes: batch.map((p) => ({
            title: p.title,
            folderPath: p.folderPath,
            content: p.content,
            tags: p.tags,
          })),
        };

        type BatchImportResponse = {
          migration: MigrationRecord;
          workspaceId: string;
          workspaceName: string;
          foldersCreated: number;
          notesImported: number;
          notesSkipped: number;
          firstNoteId: string | null;
        };

        const data: BatchImportResponse = await apiFetch<BatchImportResponse>(
          '/api/migrations/import',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );

        resolvedWorkspaceId = data.workspaceId;
        resolvedWorkspaceName = data.workspaceName;
        totalFoldersCreated += data.foldersCreated;
        totalNotesImported += data.notesImported;
        totalNotesSkipped += data.notesSkipped;
        if (!firstNoteId && data.firstNoteId) firstNoteId = data.firstNoteId;
        latestMigration = data.migration;
      }

      setImportSummary({
        workspaceId: resolvedWorkspaceId,
        workspaceName: resolvedWorkspaceName,
        foldersCreated: totalFoldersCreated,
        notesImported: totalNotesImported,
        notesSkipped: totalNotesSkipped,
        firstNoteId,
      });
      setParseResult(null);
      setSelectedIds(new Set());
      setPreviewPage(null);
      if (latestMigration) {
        const finalRecord = latestMigration;
        setHistory((prev) => [finalRecord, ...prev.filter((m) => m.id !== finalRecord.id)]);
      }
      await onMigrationComplete({
        workspaceId: resolvedWorkspaceId,
        firstNoteId,
        openWorkspace: false,
      });
    } catch (err) {
      if (totalNotesImported > 0 && latestMigration) {
        const partialRecord = latestMigration;
        setHistory((prev) => [partialRecord, ...prev.filter((m) => m.id !== partialRecord.id)]);
        await onMigrationComplete({
          workspaceId: resolvedWorkspaceId,
          firstNoteId,
          openWorkspace: false,
        });
        setError(
          `Imported ${totalNotesImported} page(s) before hitting an error: ${
            err instanceof Error ? err.message : 'Migration interrupted.'
          }`
        );
      } else {
        setError(err instanceof Error ? err.message : 'Migration failed. Please try again.');
      }
    } finally {
      setImporting(false);
      setBatchProgress(null);
    }
  };

  return (
    <div className={embedded ? 'w-full bg-white dark:bg-slate-950' : 'flex-1 min-h-0 overflow-y-auto bg-slate-50/70 dark:bg-slate-950'}>
      {/* Page Header */}
      <div className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 w-9 h-9 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate flex items-center gap-2">
              <FolderInput className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Migrate Data</span>
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Importing into @{user.username}&apos;s personal account
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6">
        {!canImport && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Your account has view-only access. Ask an admin to upgrade your role to Editor to migrate data from Notion or OneNote.
            </span>
          </div>
        )}

        {/* Success Summary */}
        {importSummary && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/90 dark:bg-emerald-950/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                  Migration complete
                </h2>
                <p className="text-xs text-emerald-800/90 dark:text-emerald-200/90 mt-1">
                  Imported <strong>{importSummary.notesImported}</strong> page(s) and{' '}
                  <strong>{importSummary.foldersCreated}</strong> folder(s) into{' '}
                  <strong>{importSummary.workspaceName}</strong>
                  {importSummary.notesSkipped > 0
                    ? ` (${importSummary.notesSkipped} unsupported or empty file(s) skipped).`
                    : '.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void onMigrationComplete({
                  workspaceId: importSummary.workspaceId,
                  firstNoteId: importSummary.firstNoteId,
                  openWorkspace: true,
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold shrink-0 transition-colors"
            >
              <span>Open Workspace</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Step 1: Choose Source */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Choose source app
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['notion', 'onenote'] as MigrationSource[]).map((key) => {
              const item = SOURCE_INFO[key];
              const active = source === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectSource(key)}
                  className={`text-left rounded-2xl border-2 p-4 transition-all ${
                    active
                      ? item.accentClass
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center font-display font-bold text-sm shrink-0 ${
                          key === 'notion'
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'bg-blue-600 text-white'
                        }`}
                      >
                        {key === 'notion' ? 'N' : <BookOpen className="w-4 h-4" />}
                      </span>
                      <div>
                        <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.tagline}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        active
                          ? key === 'notion'
                            ? 'border-slate-900 dark:border-white'
                            : 'border-blue-600 dark:border-blue-400'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {active && (
                        <span
                          className={`w-2 h-2 rounded-full ${
                            key === 'notion'
                              ? 'bg-slate-900 dark:bg-white'
                              : 'bg-blue-600 dark:bg-blue-400'
                          }`}
                        />
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <p className="font-medium text-slate-800 dark:text-slate-100">
              How to export from {info.name}:
            </p>
            <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {info.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </section>

        {/* Step 2: Upload Export */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
              2
            </span>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Upload your {info.name} export
            </h2>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={info.accept}
            onChange={(e) => {
              if (e.target.files) {
                void handleFiles(e.target.files);
              }
              e.target.value = '';
            }}
            className="hidden"
          />

          <button
            type="button"
            disabled={!canImport || parsing}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              if (canImport) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (canImport && e.dataTransfer.files?.length) {
                void handleFiles(e.dataTransfer.files);
              }
            }}
            className={`w-full rounded-2xl border-2 border-dashed px-5 py-8 text-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              isDragging
                ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500/70'
            }`}
          >
            {parsing ? (
              <Loader2 className="w-7 h-7 mx-auto text-blue-600 animate-spin mb-2" />
            ) : (
              <Upload className="w-7 h-7 mx-auto text-slate-400 mb-2" />
            )}
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              {parsing
                ? 'Reading and converting export…'
                : parseResult
                ? `Loaded: ${parseResult.sourceFileName} (click to replace)`
                : `Click to choose or drag your ${info.name} files here`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {info.fileHint}
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5">
              Max 500 MB archive · Up to 2,000 pages · Parsed locally in your browser (images/PDFs skipped automatically)
            </p>
          </button>

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {parseResult && parseResult.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 space-y-1">
              {parseResult.warnings.map((w, idx) => (
                <p key={idx}>• {w}</p>
              ))}
            </div>
          )}
        </section>

        {/* Step 3: Destination & Preview */}
        {parseResult && parseResult.pages.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Review pages &amp; destination
              </h2>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              {/* Target Workspace Mode */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 max-w-sm">
                <button
                  type="button"
                  disabled={!canCreateWorkspace}
                  onClick={() => setTargetMode('new')}
                  className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-colors disabled:opacity-40 ${
                    targetMode === 'new'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  New Workspace
                </button>
                <button
                  type="button"
                  disabled={workspaces.length === 0}
                  onClick={() => setTargetMode('existing')}
                  className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-colors disabled:opacity-40 ${
                    targetMode === 'existing'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Existing Workspace
                </button>
              </div>

              {targetMode === 'new' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      New workspace name
                    </label>
                    <input
                      type="text"
                      value={newWorkspaceName}
                      onChange={(e) => setNewWorkspaceName(e.target.value)}
                      maxLength={80}
                      placeholder={`${info.name} Import`}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Color
                    </label>
                    <div className="flex items-center gap-2 py-1.5">
                      {WS_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setNewWorkspaceColor(hex)}
                          className={`w-6 h-6 rounded-full transition-transform ${
                            newWorkspaceColor === hex
                              ? 'ring-2 ring-offset-2 ring-blue-600 dark:ring-offset-slate-900 scale-110'
                              : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Color ${hex}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Destination workspace (yours only)
                  </label>
                  <select
                    value={targetWorkspaceId}
                    onChange={(e) => setTargetWorkspaceId(e.target.value)}
                    className="w-full max-w-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Folder Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveFolders}
                    onChange={(e) => setPreserveFolders(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Preserve original folder &amp; section hierarchy</span>
                </label>
                <div>
                  <input
                    type="text"
                    value={rootFolderName}
                    onChange={(e) => setRootFolderName(e.target.value)}
                    maxLength={64}
                    placeholder="Optional parent folder (e.g. Archive)"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>

            {/* Selectable Pages List */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === parseResult.pages.length && parseResult.pages.length > 0}
                    onChange={toggleAll}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>
                    {selectedIds.size} of {parseResult.pages.length} pages selected
                  </span>
                </label>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {uniqueFolderCount} folder(s)
                  {parseResult.skippedFiles.length > 0
                    ? ` · ${parseResult.skippedFiles.length} non-document file(s) skipped`
                    : ''}
                </div>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                {parseResult.pages.map((page) => {
                  const checked = selectedIds.has(page.id);
                  return (
                    <div
                      key={page.id}
                      className="px-4 py-2 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePage(page.id)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                        aria-label={`Select ${page.title}`}
                      />
                      <FormatIcon format={page.format} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                          {page.title}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {preserveFolders && page.folderPath.length > 0 && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <Folder className="w-2.5 h-2.5 shrink-0" />
                              {page.folderPath.join(' / ')}
                            </span>
                          )}
                          {page.tags.length > 0 && (
                            <span className="text-blue-600 dark:text-blue-400 truncate">
                              {page.tags.map((t) => `#${t}`).join(' ')}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                        {formatBadge(page.format)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewPage(page)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                        title="Preview converted Markdown"
                        aria-label={`Preview ${page.title}`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Private to @{user.username} — other logged-in users cannot see this import.
                </span>
                <button
                  type="button"
                  disabled={!canImport || importing || selectedPages.length === 0}
                  onClick={() => void handleRunMigration()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2 text-xs font-semibold transition-colors shrink-0"
                >
                  {importing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        {batchProgress && batchProgress.total > 1
                          ? `Migrating batch ${batchProgress.current} / ${batchProgress.total}…`
                          : 'Migrating…'}
                      </span>
                    </>
                  ) : (
                    <>
                      <FolderInput className="w-3.5 h-3.5" />
                      <span>Migrate {selectedPages.length} Page{selectedPages.length === 1 ? '' : 's'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Per-User Migration History */}
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Your Migration History</span>
            </h2>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              @{user.username}
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {loadingHistory ? (
              <div className="px-4 py-6 text-center text-xs text-slate-400">
                Loading history…
              </div>
            ) : history.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                No migrations yet for your account.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.map((m) => (
                  <div
                    key={m.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                            m.source === 'notion'
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {m.source}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-white truncate">
                          {m.workspaceName}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {m.notesImported} page(s) · {m.foldersCreated} folder(s)
                        {m.notesSkipped > 0 ? ` · ${m.notesSkipped} skipped` : ''}
                        {m.fileName ? ` · ${m.fileName}` : ''}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                      {formatDate(m.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Plain-Text Markdown Preview Drawer */}
      {previewPage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setPreviewPage(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {previewPage.title}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {previewPage.sourcePath}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPage(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-4 text-xs font-mono leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words bg-slate-50/70 dark:bg-slate-950/60">
              {previewPage.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
