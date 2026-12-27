import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  GitBranch,
  PenTool,
  Upload,
  X,
} from 'lucide-react';
import type { ItemType } from '../types';
import {
  detectImportTypeFromFile,
  detectImportTypeFromText,
  parseDrawioImport,
  parseExcalidrawImport,
  parseNoteImport,
  readFileAsText,
  titleFromFilename,
} from '../utils/importHelpers';

interface ImportModalProps {
  /** If provided, locks the modal to importing this item type. */
  lockedType?: ItemType;
  /** Initial tab when unlocked. */
  initialType?: ItemType;
  /** Heading override. */
  heading?: string;
  /** Label for the submit button. */
  confirmLabel?: string;
  /** When true, shows a Title input for creating a new workspace item. */
  showTitleField?: boolean;
  onClose: () => void;
  onImport: (payload: { type: ItemType; title: string; content: string }) => Promise<void> | void;
}

const TYPE_META: Record<
  ItemType,
  {
    label: string;
    accept: string;
    fileHint: string;
    defaultTitle: string;
    icon: React.ReactNode;
  }
> = {
  note: {
    label: 'Note (.md / .txt)',
    accept: '.md,.markdown,.txt,text/markdown,text/plain',
    fileHint: 'Supports Markdown (.md, .markdown) and plain text (.txt)',
    defaultTitle: 'Imported Note',
    icon: <FileText className="w-3.5 h-3.5" />,
  },
  canvas: {
    label: 'Canvas (.excalidraw)',
    accept: '.excalidraw,.json,application/json',
    fileHint: 'Supports Excalidraw scene files (.excalidraw, .json)',
    defaultTitle: 'Imported Sketch',
    icon: <PenTool className="w-3.5 h-3.5" />,
  },
  diagram: {
    label: 'Diagram (.drawio)',
    accept: '.drawio,.xml,text/xml,application/xml',
    fileHint: 'Supports draw.io files (.drawio, .xml), including compressed exports',
    defaultTitle: 'Imported Diagram',
    icon: <GitBranch className="w-3.5 h-3.5" />,
  },
};

export const ImportModal: React.FC<ImportModalProps> = ({
  lockedType,
  initialType = 'note',
  heading,
  confirmLabel,
  showTitleField = true,
  onClose,
  onImport,
}) => {
  const [selectedType, setSelectedType] = useState<ItemType>(lockedType || initialType);
  const [title, setTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [validatedContent, setValidatedContent] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeMeta = TYPE_META[selectedType];

  useEffect(() => {
    let cancelled = false;

    const validate = async () => {
      if (!rawText.trim()) {
        setStatus(null);
        setValidatedContent(null);
        return;
      }

      if (selectedType === 'note') {
        const parsed = parseNoteImport(rawText, fileName || undefined);
        if (!cancelled) {
          setValidatedContent(parsed.content);
          setStatus({ ok: true, message: `${parsed.content.split('\n').length} lines ready` });
        }
        return;
      }

      if (selectedType === 'canvas') {
        const res = parseExcalidrawImport(rawText);
        if (!cancelled) {
          if (res.ok) {
            setValidatedContent(res.content);
            setStatus({ ok: true, message: res.summary });
          } else {
            setValidatedContent(null);
            setStatus({ ok: false, message: res.error });
          }
        }
        return;
      }

      const res = await parseDrawioImport(rawText);
      if (!cancelled) {
        if (res.ok) {
          setValidatedContent(res.content);
          setStatus({ ok: true, message: res.summary });
        } else {
          setValidatedContent(null);
          setStatus({ ok: false, message: res.error });
        }
      }
    };

    void validate();
    return () => {
      cancelled = true;
    };
  }, [rawText, selectedType, fileName]);

  const handleFile = async (file: File) => {
    const text = await readFileAsText(file);
    const detected = lockedType || detectImportTypeFromFile(file) || detectImportTypeFromText(text) || selectedType;
    setSelectedType(detected);
    setFileName(file.name);
    setRawText(text);
    if (showTitleField) {
      setTitle(titleFromFilename(file.name, TYPE_META[detected].defaultTitle));
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim() || submitting) return;

    setSubmitting(true);
    try {
      let finalContent = validatedContent;
      let finalTitle = title.trim();

      if (selectedType === 'note') {
        const parsed = parseNoteImport(rawText, fileName || undefined);
        finalContent = parsed.content;
        if (!finalTitle) finalTitle = parsed.title;
      } else if (selectedType === 'canvas') {
        const res = parseExcalidrawImport(rawText);
        if (!res.ok) {
          setStatus({ ok: false, message: res.error });
          setSubmitting(false);
          return;
        }
        finalContent = res.content;
        if (!finalTitle) {
          finalTitle = fileName ? titleFromFilename(fileName, activeMeta.defaultTitle) : activeMeta.defaultTitle;
        }
      } else {
        const res = await parseDrawioImport(rawText);
        if (!res.ok) {
          setStatus({ ok: false, message: res.error });
          setSubmitting(false);
          return;
        }
        finalContent = res.content;
        if (!finalTitle) {
          finalTitle = fileName ? titleFromFilename(fileName, activeMeta.defaultTitle) : activeMeta.defaultTitle;
        }
      }

      if (!finalContent) {
        setSubmitting(false);
        return;
      }

      await onImport({
        type: selectedType,
        title: finalTitle || activeMeta.defaultTitle,
        content: finalContent,
      });
      onClose();
    } catch (err) {
      setStatus({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to import file.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = Boolean(rawText.trim() && status?.ok && !submitting);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Upload className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {heading ||
                (lockedType
                  ? `Import ${lockedType === 'canvas' ? 'Canvas' : lockedType === 'diagram' ? 'Diagram' : 'Note'} File`
                  : 'Import File')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Type Switcher (only when unlocked) */}
          {!lockedType && (
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              {(['note', 'canvas', 'diagram'] as ItemType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setSelectedType(t);
                    setRawText('');
                    setFileName(null);
                    setStatus(null);
                    setValidatedContent(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                    selectedType === t
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {TYPE_META[t].icon}
                  <span className="capitalize">{t}</span>
                </button>
              ))}
            </div>
          )}

          {/* Optional Title */}
          {showTitleField && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={activeMeta.defaultTitle}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {/* File Upload Zone */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept={activeMeta.accept}
              onChange={handleFileInput}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`w-full rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-slate-300 dark:border-slate-700 hover:border-blue-500/70 bg-slate-50/70 dark:bg-slate-950/50'
              }`}
            >
              <Upload className="w-6 h-6 mx-auto text-slate-400 mb-2" />
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                {fileName ? `Selected: ${fileName}` : 'Click to choose or drag a file here'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {activeMeta.fileHint}
              </p>
            </button>
          </div>

          {/* Live Validation Status */}
          {status && (
            <div
              className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${
                status.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60'
              }`}
            >
              {status.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{status.message}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors"
          >
            {submitting ? 'Importing…' : confirmLabel || 'Import'}
          </button>
        </div>
      </form>
    </div>
  );
};
