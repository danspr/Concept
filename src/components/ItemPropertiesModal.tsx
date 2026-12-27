import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Folder as FolderIcon,
  Info,
  PenTool,
  Workflow,
  X,
} from 'lucide-react';
import type { Category, Folder, NoteItem, Workspace } from '../types';

interface ItemPropertiesModalProps {
  note: NoteItem;
  workspace?: Workspace;
  folders: Folder[];
  category?: Category;
  allNotes: NoteItem[];
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildFolderPath(folderId: string | null, folders: Folder[]): string {
  if (!folderId) return 'Root';
  const byId = new Map(folders.map((f) => [f.id, f]));
  const parts: string[] = [];
  const seen = new Set<string>();
  let curr = byId.get(folderId);
  while (curr && !seen.has(curr.id)) {
    seen.add(curr.id);
    parts.unshift(curr.name);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  return parts.length > 0 ? parts.join(' / ') : 'Root';
}

interface NoteMetrics {
  words: number;
  chars: number;
  charsNoSpaces: number;
  lines: number;
  readingMinutes: number;
  headings: number;
  codeBlocks: number;
  tasksDone: number;
  tasksTotal: number;
  outgoingLinks: number;
  backlinks: number;
}

function computeNoteMetrics(note: NoteItem, allNotes: NoteItem[]): NoteMetrics {
  const content = note.content || '';
  const trimmed = content.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = content.length;
  const charsNoSpaces = content.replace(/\s+/g, '').length;
  const lines = content ? content.split(/\r?\n/).length : 0;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));

  const headings = (content.match(/^#{1,6}\s+/gm) || []).length;
  const codeFences = (content.match(/^```/gm) || []).length;
  const codeBlocks = Math.floor(codeFences / 2);
  const tasksDone = (content.match(/^\s*[-*]\s+\[[xX]\]\s+/gm) || []).length;
  const tasksOpen = (content.match(/^\s*[-*]\s+\[ \]\s+/gm) || []).length;
  const outgoingLinks = (content.match(/\[\[[^\]]+\]\]/g) || []).length;

  const needle = `[[${note.title.trim().toLowerCase()}]]`;
  const backlinks = allNotes.filter(
    (n) => n.id !== note.id && n.content.toLowerCase().includes(needle)
  ).length;

  return {
    words,
    chars,
    charsNoSpaces,
    lines,
    readingMinutes,
    headings,
    codeBlocks,
    tasksDone,
    tasksTotal: tasksDone + tasksOpen,
    outgoingLinks,
    backlinks,
  };
}

interface CanvasMetrics {
  totalElements: number;
  shapes: number;
  connectors: number;
  freedraw: number;
  text: number;
  images: number;
  files: number;
  background: string;
}

function computeCanvasMetrics(content: string): CanvasMetrics {
  const empty: CanvasMetrics = {
    totalElements: 0,
    shapes: 0,
    connectors: 0,
    freedraw: 0,
    text: 0,
    images: 0,
    files: 0,
    background: 'Default',
  };
  if (!content.trim()) return empty;
  try {
    const parsed = JSON.parse(content) as {
      elements?: Array<{ type?: string; isDeleted?: boolean }>;
      appState?: { viewBackgroundColor?: string };
      files?: Record<string, unknown>;
    };
    const elements = Array.isArray(parsed.elements)
      ? parsed.elements.filter((el) => el && !el.isDeleted)
      : [];
    let shapes = 0;
    let connectors = 0;
    let freedraw = 0;
    let text = 0;
    let images = 0;

    for (const el of elements) {
      const type = el.type || '';
      if (type === 'rectangle' || type === 'ellipse' || type === 'diamond' || type === 'frame') {
        shapes += 1;
      } else if (type === 'line' || type === 'arrow') {
        connectors += 1;
      } else if (type === 'freedraw') {
        freedraw += 1;
      } else if (type === 'text') {
        text += 1;
      } else if (type === 'image') {
        images += 1;
      }
    }

    const files = parsed.files && typeof parsed.files === 'object' ? Object.keys(parsed.files).length : 0;
    const background =
      typeof parsed.appState?.viewBackgroundColor === 'string' && parsed.appState.viewBackgroundColor
        ? parsed.appState.viewBackgroundColor
        : 'Default';

    return {
      totalElements: elements.length,
      shapes,
      connectors,
      freedraw,
      text,
      images,
      files,
      background,
    };
  } catch {
    return empty;
  }
}

interface DiagramMetrics {
  pages: number;
  pageNames: string[];
  shapes: number;
  connectors: number;
  format: string;
}

function computeDiagramMetrics(content: string): DiagramMetrics {
  if (!content.trim()) {
    return { pages: 1, pageNames: ['Page-1'], shapes: 0, connectors: 0, format: 'Empty' };
  }
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(content, 'text/xml');
    if (doc.querySelector('parsererror')) {
      return { pages: 1, pageNames: ['Page-1'], shapes: 0, connectors: 0, format: 'XML' };
    }

    const rootTag = doc.documentElement?.tagName || 'xml';
    const diagrams = Array.from(doc.getElementsByTagName('diagram'));
    const pageNames =
      diagrams.length > 0
        ? diagrams.map((d, i) => d.getAttribute('name') || `Page-${i + 1}`)
        : ['Page-1'];

    const cells = Array.from(doc.getElementsByTagName('mxCell'));
    let shapes = 0;
    let connectors = 0;
    for (const c of cells) {
      if (c.getAttribute('vertex') === '1') shapes += 1;
      else if (c.getAttribute('edge') === '1') connectors += 1;
    }

    return {
      pages: pageNames.length,
      pageNames,
      shapes,
      connectors,
      format: rootTag === 'mxfile' ? 'draw.io (mxfile)' : rootTag === 'mxGraphModel' ? 'mxGraphModel' : rootTag,
    };
  } catch {
    return { pages: 1, pageNames: ['Page-1'], shapes: 0, connectors: 0, format: 'XML' };
  }
}

const MetricTile: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3 py-2.5">
    <p className="text-[11px] text-slate-500 dark:text-slate-400">{label}</p>
    <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
      {value}
    </p>
  </div>
);

const PropertyRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-start justify-between gap-4 py-2 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0">
    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
    <div className="text-xs font-medium text-slate-900 dark:text-slate-100 text-right min-w-0 break-words">
      {children}
    </div>
  </div>
);

export const ItemPropertiesModal: React.FC<ItemPropertiesModalProps> = ({
  note,
  workspace,
  folders,
  category,
  allNotes,
  onClose,
}) => {
  const [copiedId, setCopiedId] = useState(false);

  const byteSize = useMemo(() => new TextEncoder().encode(note.content || '').length, [note.content]);
  const folderPath = useMemo(() => buildFolderPath(note.folderId, folders), [note.folderId, folders]);
  const noteMetrics = useMemo(
    () => (note.type === 'note' ? computeNoteMetrics(note, allNotes) : null),
    [note, allNotes]
  );
  const canvasMetrics = useMemo(
    () => (note.type === 'canvas' ? computeCanvasMetrics(note.content) : null),
    [note.type, note.content]
  );
  const diagramMetrics = useMemo(
    () => (note.type === 'diagram' ? computeDiagramMetrics(note.content) : null),
    [note.type, note.content]
  );

  const TypeIcon = note.type === 'canvas' ? PenTool : note.type === 'diagram' ? Workflow : FileText;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(note.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <TypeIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                {note.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 capitalize flex items-center gap-1.5">
                <Info className="w-3 h-3" />
                <span>{note.type} properties</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close properties"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Type-specific metrics */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {note.type === 'note'
                ? 'Document stats'
                : note.type === 'canvas'
                ? 'Canvas stats'
                : 'Diagram stats'}
            </h3>

            {noteMetrics && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <MetricTile label="Words" value={noteMetrics.words.toLocaleString()} />
                <MetricTile label="Characters" value={noteMetrics.chars.toLocaleString()} />
                <MetricTile
                  label="Read time"
                  value={noteMetrics.readingMinutes === 0 ? '—' : `${noteMetrics.readingMinutes} min`}
                />
                <MetricTile label="Lines" value={noteMetrics.lines.toLocaleString()} />
                <MetricTile label="Headings" value={noteMetrics.headings} />
                <MetricTile label="Code blocks" value={noteMetrics.codeBlocks} />
                <MetricTile
                  label="Checklist"
                  value={noteMetrics.tasksTotal > 0 ? `${noteMetrics.tasksDone}/${noteMetrics.tasksTotal}` : '—'}
                />
                <MetricTile label="Links out" value={noteMetrics.outgoingLinks} />
                <MetricTile label="Backlinks" value={noteMetrics.backlinks} />
              </div>
            )}

            {canvasMetrics && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <MetricTile label="Elements" value={canvasMetrics.totalElements} />
                <MetricTile label="Shapes" value={canvasMetrics.shapes} />
                <MetricTile label="Lines & arrows" value={canvasMetrics.connectors} />
                <MetricTile label="Freehand" value={canvasMetrics.freedraw} />
                <MetricTile label="Text blocks" value={canvasMetrics.text} />
                <MetricTile label="Images" value={canvasMetrics.images + canvasMetrics.files} />
                <MetricTile label="Background" value={canvasMetrics.background} />
              </div>
            )}

            {diagramMetrics && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <MetricTile label="Pages" value={diagramMetrics.pages} />
                  <MetricTile label="Shapes" value={diagramMetrics.shapes} />
                  <MetricTile label="Connectors" value={diagramMetrics.connectors} />
                  <MetricTile label="Format" value={diagramMetrics.format} />
                </div>
                {diagramMetrics.pageNames.length > 0 && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="text-slate-400 mr-1.5">Pages:</span>
                    {diagramMetrics.pageNames.join(', ')}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* General metadata */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Metadata
            </h3>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-1">
              <PropertyRow label="Type">
                <span className="capitalize">{note.type}</span>
              </PropertyRow>
              <PropertyRow label="Workspace">{workspace?.name || '—'}</PropertyRow>
              <PropertyRow label="Folder">
                <span className="inline-flex items-center gap-1">
                  <FolderIcon className="w-3 h-3 text-slate-400" />
                  <span>{folderPath}</span>
                </span>
              </PropertyRow>
              <PropertyRow label="Category">
                {category ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: category.color }}
                    />
                    <span>{category.name}</span>
                  </span>
                ) : (
                  <span className="text-slate-400 font-normal">None</span>
                )}
              </PropertyRow>
              <PropertyRow label="Tags">
                {note.tags.length > 0 ? (
                  <span className="font-mono text-[11px]">
                    {note.tags.map((t) => `#${t}`).join(' ')}
                  </span>
                ) : (
                  <span className="text-slate-400 font-normal">None</span>
                )}
              </PropertyRow>
              <PropertyRow label="Size">
                <span className="tabular-nums">{formatBytes(byteSize)}</span>
              </PropertyRow>
              <PropertyRow label="Created">
                <span className="tabular-nums">{formatDateTime(note.createdAt)}</span>
              </PropertyRow>
              <PropertyRow label="Last updated">
                <span className="tabular-nums">{formatDateTime(note.updatedAt)}</span>
              </PropertyRow>
              <PropertyRow label="Created by">
                <span className="font-mono text-[11px]">{note.createdBy || '—'}</span>
              </PropertyRow>
              <PropertyRow label="Updated by">
                <span className="font-mono text-[11px]">{note.updatedBy || '—'}</span>
              </PropertyRow>
              <PropertyRow label="Item ID">
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400"
                  title="Copy ID"
                >
                  <span className="truncate max-w-[180px]">{note.id}</span>
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
              </PropertyRow>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
