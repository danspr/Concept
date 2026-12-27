import React, { useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Bold,
  Code2,
  Columns2,
  Eye,
  FileText,
  Heading1,
  Heading2,
  Italic,
  Link2,
  List,
  ListChecks,
  PenLine,
  Quote,
  Table2,
} from 'lucide-react';
import type { NoteItem } from '../types';

interface MarkdownEditorProps {
  note: NoteItem;
  allNotes: NoteItem[];
  isEditing: boolean;
  fontSize?: number;
  onChangeContent: (content: string) => void;
  onNavigateNote: (noteId: string) => void;
  onCreateLinkedNote?: (title: string) => void;
  naturalScroll?: boolean;
}

// Convert [[Target Note]] into custom markdown links kerno-link://Target%20Note so react-markdown renders safe interactive buttons
function preprocessWikiLinks(markdown: string): string {
  return markdown.replace(/\[\[([^\]]+)\]\]/g, (_match, rawTitle: string) => {
    const clean = rawTitle.trim();
    return `[${clean}](kerno-link://${encodeURIComponent(clean)})`;
  });
}

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  note,
  allNotes,
  isEditing,
  fontSize = 16,
  onChangeContent,
  onNavigateNote,
  onCreateLinkedNote,
  naturalScroll = false,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [editLayout, setEditLayout] = useState<'split' | 'write' | 'preview'>('split');
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  const notesByTitle = useMemo(() => {
    const map = new Map<string, NoteItem>();
    for (const n of allNotes) {
      map.set(n.title.trim().toLowerCase(), n);
    }
    return map;
  }, [allNotes]);

  const incomingBacklinks = useMemo(() => {
    const needle = `[[${note.title.trim().toLowerCase()}]]`;
    return allNotes.filter((n) => {
      if (n.id === note.id) return false;
      if (n.type === 'note') {
        return n.content.toLowerCase().includes(needle);
      }
      return n.content.toLowerCase().includes(needle);
    });
  }, [allNotes, note.id, note.title]);

  const processedMarkdown = useMemo(() => preprocessWikiLinks(note.content), [note.content]);

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = note.content.slice(start, end) || placeholder;
    const next = note.content.slice(0, start) + before + selected + after + note.content.slice(end);
    onChangeContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const renderMarkdownBody = () => (
    <div
      className="kerno-prose text-slate-800 dark:text-slate-200"
      style={{ fontSize: `${fontSize}px` }}
    >
      {note.content.trim() ? (
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          urlTransform={(url) => {
            if (url.startsWith('kerno-link://')) return url;
            if (/^(https?:|mailto:)/i.test(url)) return url;
            return '#';
          }}
          components={{
            a: ({ href, children }) => {
              if (href && href.startsWith('kerno-link://')) {
                const targetTitle = decodeURIComponent(href.slice('kerno-link://'.length));
                const match = notesByTitle.get(targetTitle.toLowerCase());
                return (
                  <button
                    type="button"
                    onClick={() => {
                      if (match) {
                        onNavigateNote(match.id);
                      } else if (onCreateLinkedNote) {
                        onCreateLinkedNote(targetTitle);
                      }
                    }}
                    className={`inline-flex items-center gap-1 font-medium underline underline-offset-4 decoration-2 transition-colors ${
                      match
                        ? 'text-blue-600 dark:text-blue-400 decoration-blue-400/60 hover:text-blue-700'
                        : 'text-amber-600 dark:text-amber-400 decoration-dashed decoration-amber-400/60 hover:text-amber-700'
                    }`}
                    title={match ? `Open ${match.title}` : `Create "${targetTitle}"`}
                  >
                    <Link2 className="w-3.5 h-3.5 inline shrink-0" />
                    <span>{children}</span>
                  </button>
                );
              }
              return (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 dark:text-blue-400 underline underline-offset-4"
                >
                  {children}
                </a>
              );
            },
          }}
        >
          {processedMarkdown}
        </ReactMarkdown>
      ) : (
        <p className="text-sm text-slate-400 dark:text-slate-500 italic">
          This note is empty. Click Edit to start writing Markdown or link other notes with [[Title]].
        </p>
      )}

      <div className="mt-12 pt-6 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wide !mt-0 !mb-0">
            Backlinks ({incomingBacklinks.length})
          </h3>
        </div>
        {incomingBacklinks.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500">
            No other items link to [[{note.title}]] yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {incomingBacklinks.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => onNavigateNote(src.id)}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {src.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                    {src.type} · Updated {new Date(src.updatedAt).toLocaleDateString()}
                  </div>
                </div>
                <FileText className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (!isEditing) {
    return (
      <div className={naturalScroll ? 'px-4 sm:px-8 py-6' : 'h-full overflow-y-auto px-5 sm:px-10 py-8'}>
        <div className="max-w-3xl mx-auto">{renderMarkdownBody()}</div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Formatting & Layout Toolbar */}
      <div className="relative border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 md:px-4 py-1 md:py-2 flex items-center justify-between gap-1 md:gap-2">
        <div className="flex items-center flex-nowrap md:flex-wrap gap-0.5 md:gap-1 min-w-0 flex-1 overflow-x-auto md:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => insertSnippet('# ', '', 'Heading')}
            className="p-1.5 md:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Heading 1"
          >
            <Heading1 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('## ', '', 'Section')}
            className="p-1.5 md:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Heading 2"
          >
            <Heading2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('**', '**', 'bold')}
            className="p-1.5 md:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Bold"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('*', '*', 'italic')}
            className="p-1.5 md:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Italic"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('- ', '', 'List item')}
            className="p-1.5 md:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Bullet List"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('- [ ] ', '', 'Task')}
            className="p-1.5 md:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Checklist"
          >
            <ListChecks className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('> ', '', 'Quote')}
            className="p-1.5 md:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Blockquote"
          >
            <Quote className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('```\n', '\n```', 'code')}
            className="p-1.5 md:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Code Block"
          >
            <Code2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('\n| Column A | Column B |\n| --- | --- |\n| Value 1 | Value 2 |\n')}
            className="p-1.5 md:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Insert Table"
          >
            <Table2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowLinkPicker((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2 md:px-2.5 py-1.5 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 whitespace-nowrap shrink-0"
            title="Insert Backlink"
            aria-label="Link Note"
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">Link Note</span>
          </button>
        </div>

        {/* Backlink Picker (placed outside scroll row so it is never clipped on mobile) */}
        {showLinkPicker && (
          <div className="absolute left-2 md:left-4 right-2 md:right-auto top-full mt-1 z-30 md:w-64 max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1.5">
            <div className="px-2 py-1 text-[11px] font-medium text-slate-400">Insert [[Backlink]]</div>
            {allNotes
              .filter((n) => n.id !== note.id)
              .map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => {
                    insertSnippet(`[[${target.title}]]`);
                    setShowLinkPicker(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                >
                  <span className="truncate">{target.title}</span>
                  <span className="text-[10px] text-slate-400 capitalize shrink-0">{target.type}</span>
                </button>
              ))}
          </div>
        )}

        {/* Editor Layout Switch (desktop only; mobile uses Back button to return to Preview) */}
        <div className="hidden md:flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setEditLayout('write')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              editLayout === 'write'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>Write</span>
          </button>
          <button
            type="button"
            onClick={() => setEditLayout('split')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              editLayout === 'split'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Split</span>
          </button>
          <button
            type="button"
            onClick={() => setEditLayout('preview')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              editLayout === 'preview'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
        </div>
      </div>

      {/* Write & Live Preview Panes */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2">
        <div
          className={`h-full flex flex-col border-slate-200 dark:border-slate-800 ${
            editLayout === 'split'
              ? 'md:border-r'
              : editLayout === 'write'
              ? 'md:col-span-2'
              : 'md:hidden'
          }`}
        >
          <textarea
            ref={textareaRef}
            value={note.content}
            onChange={(e) => onChangeContent(e.target.value)}
            placeholder="Write Markdown here… Link other notes with [[Note Title]]"
            className="flex-1 w-full resize-none bg-transparent p-4 md:p-6 sm:p-8 font-mono text-sm leading-relaxed text-slate-800 dark:text-slate-200 focus:outline-none"
          />
        </div>
        {(editLayout === 'preview' || editLayout === 'split') && (
          <div
            className={`hidden md:block h-full overflow-y-auto p-6 sm:p-8 bg-slate-50/50 dark:bg-slate-950/40 ${
              editLayout === 'preview' ? 'md:col-span-2' : ''
            }`}
          >
            {renderMarkdownBody()}
          </div>
        )}
      </div>
    </div>
  );
};
