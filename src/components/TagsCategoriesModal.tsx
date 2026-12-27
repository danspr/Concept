import React, { useState } from 'react';
import { ArrowLeft, FolderKanban, Hash, Plus, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from './ConfirmModal';
import type { Category, Tag } from '../types';

interface TagsCategoriesModalProps {
  workspaceId: string;
  categories: Category[];
  tags: Tag[];
  canManage: boolean;
  onCreateCategory: (workspaceId: string, name: string, color: string) => void;
  onDeleteCategory: (id: string) => void;
  onCreateTag: (workspaceId: string, name: string) => void;
  onRenameTag: (id: string, name: string) => void;
  onDeleteTag: (id: string) => void;
  onClose: () => void;
  embedded?: boolean;
}

const CAT_COLORS = ['#2563EB', '#0D9488', '#D97706', '#DC2626', '#475569'];

export const TagsCategoriesModal: React.FC<TagsCategoriesModalProps> = ({
  workspaceId,
  categories,
  tags,
  canManage,
  onCreateCategory,
  onDeleteCategory,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  onClose,
  embedded = false,
}) => {
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState(CAT_COLORS[0]);
  const [tagName, setTagName] = useState('');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagText, setEditingTagText] = useState('');
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'category'; id: string; name: string }
    | { kind: 'tag'; id: string; name: string }
    | null
  >(null);

  const wsCategories = categories.filter((c) => c.workspaceId === workspaceId);
  const wsTags = tags.filter((t) => t.workspaceId === workspaceId);

  const header = (
    <div
      className={
        embedded
          ? 'px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 bg-white dark:bg-slate-950'
          : 'px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between'
      }
    >
      {embedded && (
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 w-10 h-10 text-slate-700 dark:text-slate-200 shrink-0"
          aria-label="Back to Profile"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h2
          className={`font-display font-bold text-slate-900 dark:text-white truncate ${
            embedded ? 'text-base' : 'text-lg'
          }`}
        >
          Tags &amp; Categories
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
          Organize notes, canvases, and diagrams across your active workspace.
        </p>
      </div>
      {!embedded && (
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>
      )}
    </div>
  );

  const body = (
    <div className={embedded ? 'p-4 space-y-6 pb-8' : 'flex-1 overflow-y-auto p-6 space-y-8'}>
      {/* Categories Section */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <FolderKanban className="w-4 h-4 text-blue-600" />
          <h3>Categories ({wsCategories.length})</h3>
        </div>

        {canManage && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (catName.trim()) {
                onCreateCategory(workspaceId, catName.trim(), catColor);
                setCatName('');
              }
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="New category name…"
              className="flex-1 min-w-[160px] rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm sm:text-xs min-h-[40px]"
            />
            <div className="flex items-center gap-1.5">
              {CAT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-6 h-6 rounded-full ${catColor === c ? 'ring-2 ring-offset-1 ring-blue-600' : ''}`}
                  aria-label={`Select color ${c}`}
                />
              ))}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-medium min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
          {wsCategories.length === 0 ? (
            <p className="p-4 text-xs text-slate-400 text-center">No categories yet.</p>
          ) : (
            wsCategories.map((c) => (
              <div key={c.id} className="flex items-center justify-between px-3.5 py-3 text-sm min-h-[48px]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                  <span className="text-slate-800 dark:text-slate-200 font-medium truncate">{c.name}</span>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setPendingDelete({ kind: 'category', id: c.id, name: c.name })}
                    className="p-2 rounded text-slate-400 hover:text-red-600 min-w-[40px] min-h-[40px] flex items-center justify-center"
                    title="Delete category"
                    aria-label={`Delete category ${c.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Tags Section */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Hash className="w-4 h-4 text-teal-600" />
          <h3>Tags ({wsTags.length})</h3>
        </div>

        {canManage && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (tagName.trim()) {
                onCreateTag(workspaceId, tagName.trim());
                setTagName('');
              }
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder="New tag (e.g. architecture)…"
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm sm:text-xs min-h-[40px]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-2 text-xs font-medium min-h-[40px] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Tag</span>
            </button>
          </form>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
          {wsTags.length === 0 ? (
            <p className="p-4 text-xs text-slate-400 text-center">No tags yet.</p>
          ) : (
            wsTags.map((t) => (
              <div key={t.id} className="flex items-center justify-between px-3.5 py-3 text-sm min-h-[48px]">
                {editingTagId === t.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (editingTagText.trim()) {
                        onRenameTag(t.id, editingTagText.trim());
                      }
                      setEditingTagId(null);
                    }}
                    className="flex-1 flex items-center gap-2 mr-2"
                  >
                    <input
                      autoFocus
                      value={editingTagText}
                      onChange={(e) => setEditingTagText(e.target.value)}
                      className="flex-1 rounded border border-blue-500 px-2.5 py-1.5 text-sm sm:text-xs bg-transparent"
                    />
                    <button type="submit" className="text-xs text-blue-600 font-medium px-2 py-1">
                      Save
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!canManage) return;
                      setEditingTagId(t.id);
                      setEditingTagText(t.name);
                    }}
                    className="text-slate-800 dark:text-slate-200 font-mono text-xs hover:text-blue-600 text-left"
                    title={canManage ? 'Click to rename tag across all notes' : undefined}
                  >
                    #{t.name}
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setPendingDelete({ kind: 'tag', id: t.id, name: t.name })}
                    className="p-2 rounded text-slate-400 hover:text-red-600 min-w-[40px] min-h-[40px] flex items-center justify-center"
                    title="Delete tag"
                    aria-label={`Delete tag ${t.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );

  const confirmModal = (
    <ConfirmDialog
      open={Boolean(pendingDelete)}
      title={
        pendingDelete?.kind === 'category'
          ? `Delete category "${pendingDelete.name}"?`
          : `Delete tag "#${pendingDelete?.name}"?`
      }
      description={
        pendingDelete?.kind === 'category' ? (
          <>
            Items assigned to <strong>{pendingDelete.name}</strong> will have their category cleared.
          </>
        ) : (
          <>
            The tag <strong>#{pendingDelete?.name}</strong> will be removed from all items in this workspace.
          </>
        )
      }
      confirmLabel={pendingDelete?.kind === 'category' ? 'Delete Category' : 'Delete Tag'}
      onCancel={() => setPendingDelete(null)}
      onConfirm={() => {
        if (!pendingDelete) return;
        if (pendingDelete.kind === 'category') {
          onDeleteCategory(pendingDelete.id);
        } else {
          onDeleteTag(pendingDelete.id);
        }
        setPendingDelete(null);
      }}
    />
  );

  if (embedded) {
    return (
      <div className="bg-white dark:bg-slate-950 min-h-full">
        {header}
        {body}
        {confirmModal}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {header}
        {body}
      </div>
      {confirmModal}
    </div>
  );
};
