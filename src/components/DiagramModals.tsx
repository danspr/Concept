import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Library,
  Plus,
  Printer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BUILTIN_LIBRARIES,
  EXTRA_SHAPES,
  parseCustomLibraryFile,
  type CustomShapeLibrary,
  type ShapeLibraryMeta,
} from '../data/diagramLibraries';
import { ConfirmDialog } from './ConfirmModal';

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'svg' | 'xml' | 'html' | 'pdf';

export interface DiagramExportOptions {
  format: ExportFormat;
  scale: number;
  border: number;
  transparent: boolean;
  includeGrid: boolean;
  selectionOnly: boolean;
  embedDiagramXml: boolean;
  filename: string;
}

interface DiagramExportModalProps {
  defaultFilename: string;
  hasSelection: boolean;
  onClose: () => void;
  onExport: (options: DiagramExportOptions) => void;
  onCopyMarkup: (options: DiagramExportOptions) => void;
}

const FORMAT_OPTIONS: Array<{ id: ExportFormat; label: string; desc: string }> = [
  { id: 'png', label: 'PNG', desc: 'Raster image with optional transparency' },
  { id: 'jpeg', label: 'JPEG', desc: 'Compact photo-friendly raster image' },
  { id: 'webp', label: 'WebP', desc: 'Modern compressed web image' },
  { id: 'svg', label: 'SVG', desc: 'Crisp vector image (draw.io compatible)' },
  { id: 'xml', label: 'XML (.drawio)', desc: 'Editable multi-page diagram source' },
  { id: 'html', label: 'HTML', desc: 'Standalone webpage with embedded SVG' },
  { id: 'pdf', label: 'PDF / Print', desc: 'Printable sheet via browser print dialog' },
];

export const DiagramExportModal: React.FC<DiagramExportModalProps> = ({
  defaultFilename,
  hasSelection,
  onClose,
  onExport,
  onCopyMarkup,
}) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState(2);
  const [border, setBorder] = useState(24);
  const [transparent, setTransparent] = useState(false);
  const [includeGrid, setIncludeGrid] = useState(false);
  const [selectionOnly, setSelectionOnly] = useState(false);
  const [embedDiagramXml, setEmbedDiagramXml] = useState(true);
  const [filename, setFilename] = useState(defaultFilename);

  const isRaster = format === 'png' || format === 'jpeg' || format === 'webp';
  const isTextCopyable = format === 'svg' || format === 'xml' || format === 'html';

  const buildOpts = (): DiagramExportOptions => ({
    format,
    scale,
    border: Math.max(0, Math.min(120, Number(border) || 0)),
    transparent: format === 'jpeg' ? false : transparent,
    includeGrid,
    selectionOnly: hasSelection && selectionOnly,
    embedDiagramXml,
    filename: filename.trim() || 'kerno-diagram',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222428] shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-[#4a7cff]" />
            <h2 className="text-sm font-semibold">Export Diagram</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Format Grid */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Format</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {FORMAT_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFormat(f.id)}
                  className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                    format === f.id
                      ? 'border-[#4a7cff] bg-[#4a7cff]/15 text-[#4a7cff] font-semibold'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  <div>{f.label}</div>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              {FORMAT_OPTIONS.find((f) => f.id === format)?.desc}
            </p>
          </div>

          {/* Filename */}
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">File name</label>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="kerno-diagram"
              className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#191b1e] px-3 py-1.5 text-xs focus:outline-none focus:border-[#4a7cff]"
            />
          </div>

          {/* Scale & Border */}
          {format !== 'xml' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isRaster ? 'Zoom / Resolution' : 'Zoom'}
                </label>
                <select
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#191b1e] px-2.5 py-1.5 text-xs"
                >
                  <option value={1}>100% (1x)</option>
                  <option value={1.5}>150% (1.5x)</option>
                  <option value={2}>200% (2x Retina)</option>
                  <option value={3}>300% (3x High-DPI)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Border width (px)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={border}
                  onChange={(e) => setBorder(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#191b1e] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#4a7cff]"
                />
              </div>
            </div>
          )}

          {/* Checkboxes */}
          {format !== 'xml' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {format !== 'jpeg' && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transparent}
                    onChange={(e) => setTransparent(e.target.checked)}
                    className="rounded accent-[#4a7cff]"
                  />
                  <span>Transparent background</span>
                </label>
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeGrid}
                  onChange={(e) => setIncludeGrid(e.target.checked)}
                  className="rounded accent-[#4a7cff]"
                />
                <span>Include grid</span>
              </label>
              <label className={`flex items-center gap-2 ${hasSelection ? 'cursor-pointer' : 'opacity-45 cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  disabled={!hasSelection}
                  checked={hasSelection && selectionOnly}
                  onChange={(e) => setSelectionOnly(e.target.checked)}
                  className="rounded accent-[#4a7cff]"
                />
                <span>Selection only</span>
              </label>
              {format === 'svg' && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={embedDiagramXml}
                    onChange={(e) => setEmbedDiagramXml(e.target.checked)}
                    className="rounded accent-[#4a7cff]"
                  />
                  <span>Include copy of diagram</span>
                </label>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#1c1e21] flex items-center justify-between gap-2">
          <div>
            {isTextCopyable && (
              <button
                type="button"
                onClick={() => {
                  onCopyMarkup(buildOpts());
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-200/60 dark:hover:bg-white/10 text-xs font-medium"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy {format.toUpperCase()}</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onExport(buildOpts());
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#4a7cff] hover:bg-[#3a6bf0] text-white text-xs font-medium transition-colors"
            >
              {format === 'pdf' ? <Printer className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              <span>{format === 'pdf' ? 'Print / Save PDF' : 'Export'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface DiagramLibrariesModalProps {
  enabledLibraries: Record<ShapeLibraryMeta['id'], boolean>;
  customLibraries: CustomShapeLibrary[];
  shapeCounts: Record<string, number>;
  onToggleBuiltin: (id: ShapeLibraryMeta['id']) => void;
  onToggleCustom: (id: string) => void;
  onImportCustomLibrary: (lib: CustomShapeLibrary) => void;
  onCreateCustomLibrary: (name: string) => void;
  onDeleteCustomLibrary: (id: string) => void;
  onClose: () => void;
}

export const DiagramLibrariesModal: React.FC<DiagramLibrariesModalProps> = ({
  enabledLibraries,
  customLibraries,
  shapeCounts,
  onToggleBuiltin,
  onToggleCustom,
  onImportCustomLibrary,
  onCreateCustomLibrary,
  onDeleteCustomLibrary,
  onClose,
}) => {
  const [newLibName, setNewLibName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingDeleteLib, setPendingDeleteLib] = useState<CustomShapeLibrary | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseCustomLibraryFile(text, file.name);
      if (!parsed) {
        setImportError('Could not read library file. Expected draw.io <mxlibrary> XML or JSON array of shapes.');
        return;
      }
      onImportCustomLibrary(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222428] shadow-2xl overflow-hidden flex flex-col max-h-[85vh] text-slate-900 dark:text-slate-100"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Library className="w-4 h-4 text-[#4a7cff]" />
            <h2 className="text-sm font-semibold">Shape Libraries</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          {/* Built-in Libraries */}
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Built-in Libraries</p>
            <div className="space-y-1.5">
              {BUILTIN_LIBRARIES.map((lib) => {
                const checked = Boolean(enabledLibraries[lib.id]);
                const count =
                  shapeCounts[lib.id] ?? EXTRA_SHAPES.filter((s) => s.library === lib.id).length;
                return (
                  <button
                    key={lib.id}
                    type="button"
                    onClick={() => onToggleBuiltin(lib.id)}
                    className={`w-full flex items-start gap-3 p-2.5 rounded-xl border text-left transition-colors ${
                      checked
                        ? 'border-[#4a7cff] bg-[#4a7cff]/10'
                        : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                        checked
                          ? 'bg-[#4a7cff] border-[#4a7cff] text-white'
                          : 'border-slate-300 dark:border-white/25'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs">{lib.name}</span>
                        <span className="text-[10px] text-slate-400 tabular-nums">{count} shapes</span>
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {lib.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Libraries */}
          <div className="space-y-2 border-t border-slate-200 dark:border-white/10 pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Custom Libraries</p>
              <input
                ref={fileRef}
                type="file"
                accept=".xml,.json,.drawio,text/xml,application/json"
                onChange={handleFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 text-[11px] font-medium"
              >
                <Upload className="w-3 h-3" />
                <span>Import .xml / .json</span>
              </button>
            </div>

            {importError && (
              <p className="text-[11px] text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1.5">
                {importError}
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newLibName.trim()) {
                  onCreateCustomLibrary(newLibName.trim());
                  setNewLibName('');
                }
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={newLibName}
                onChange={(e) => setNewLibName(e.target.value)}
                placeholder="New custom library name…"
                className="flex-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#191b1e] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#4a7cff]"
              />
              <button
                type="submit"
                disabled={!newLibName.trim()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#4a7cff] hover:bg-[#3a6bf0] disabled:opacity-40 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            {customLibraries.length === 0 ? (
              <p className="text-[11px] text-slate-400 italic py-1">
                No custom libraries yet. Import a draw.io &lt;mxlibrary&gt; file or create one above.
              </p>
            ) : (
              <div className="space-y-1.5">
                {customLibraries.map((lib) => (
                  <div
                    key={lib.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                      lib.enabled
                        ? 'border-[#4a7cff] bg-[#4a7cff]/10'
                        : 'border-slate-200 dark:border-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleCustom(lib.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          lib.enabled
                            ? 'bg-[#4a7cff] border-[#4a7cff] text-white'
                            : 'border-slate-300 dark:border-white/25'
                        }`}
                      >
                        {lib.enabled && <Check className="w-3 h-3" />}
                      </span>
                      <span className="truncate font-medium">{lib.name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                        {lib.items.length} shapes
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteLib(lib)}
                      className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                      title="Delete custom library"
                      aria-label={`Delete custom library ${lib.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#1c1e21] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#4a7cff] hover:bg-[#3a6bf0] text-white text-xs font-medium"
          >
            Apply
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteLib)}
        title={`Delete library "${pendingDeleteLib?.name || ''}"?`}
        description="This custom shape library and its shapes will be removed from this diagram."
        confirmLabel="Delete Library"
        onCancel={() => setPendingDeleteLib(null)}
        onConfirm={() => {
          if (!pendingDeleteLib) return;
          onDeleteCustomLibrary(pendingDeleteLib.id);
          setPendingDeleteLib(null);
        }}
      />
    </div>
  );
};

interface DiagramTextPromptModalProps {
  title: string;
  label: string;
  initialValue: string;
  placeholder: string;
  confirmLabel: string;
  onConfirm: (value: string) => void;
  onClose: () => void;
}

export const DiagramTextPromptModal: React.FC<DiagramTextPromptModalProps> = ({
  title,
  label,
  initialValue,
  placeholder,
  confirmLabel,
  onConfirm,
  onClose,
}) => {
  const [val, setVal] = useState(initialValue);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(val.trim());
          onClose();
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222428] shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
      >
        <div className="px-5 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-1.5 text-xs">
          <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</label>
          <input
            autoFocus
            type="text"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder={placeholder}
            className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#191b1e] px-3 py-2 text-xs focus:outline-none focus:border-[#4a7cff]"
          />
        </div>
        <div className="px-5 py-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#1c1e21] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg bg-[#4a7cff] hover:bg-[#3a6bf0] text-white text-xs font-medium"
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};

interface DiagramPropertiesModalProps {
  pageName: string;
  pageCount: number;
  vertices: number;
  edges: number;
  paperLabel: string;
  gridSize: number;
  zoomPct: number;
  onClose: () => void;
}

export const DiagramPropertiesModal: React.FC<DiagramPropertiesModalProps> = ({
  pageName,
  pageCount,
  vertices,
  edges,
  paperLabel,
  gridSize,
  zoomPct,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    onClick={onClose}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222428] shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
    >
      <div className="px-5 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Diagram Properties</h2>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
        <span className="text-slate-400">Active Page</span>
        <span className="font-medium truncate text-right">{pageName || 'Page-1'}</span>
        <span className="text-slate-400">Total Pages</span>
        <span className="font-medium tabular-nums text-right">{pageCount}</span>
        <span className="text-slate-400">Shapes</span>
        <span className="font-medium tabular-nums text-right">{vertices}</span>
        <span className="text-slate-400">Connectors</span>
        <span className="font-medium tabular-nums text-right">{edges}</span>
        <span className="text-slate-400">Paper Size</span>
        <span className="font-medium text-right">{paperLabel}</span>
        <span className="text-slate-400">Grid Size</span>
        <span className="font-medium tabular-nums text-right">{gridSize} pt</span>
        <span className="text-slate-400">Zoom</span>
        <span className="font-medium tabular-nums text-right">{zoomPct}%</span>
      </div>
      <div className="px-5 py-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#1c1e21] flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg bg-[#4a7cff] hover:bg-[#3a6bf0] text-white text-xs font-medium"
        >
          Close
        </button>
      </div>
    </div>
  </div>
);
