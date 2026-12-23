"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  FileText,
  ListPlus,
  MoreVertical,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import TrackerDialog from "./TrackerDialog";
import EmptyState from "@/components/ui/EmptyState";
import {
  TRACKER_COLLECTIONS,
  buildTrackerOrderSwap,
  computeBookProgress,
  parseBulkChapterLines,
} from "@/utils/tracker";
import {
  bulkAddTrackerChapters,
  createTrackerBook,
  createTrackerChapter,
  swapTrackerOrder,
  updateTrackerBook,
  updateTrackerChapter,
} from "@/services/trackerService";
import {
  useTrackerBooks,
  useTrackerChaptersForBook,
} from "@/hooks/useStudyTrackerData";

function BookFormModal({ open, initialBook, onClose, onSave }) {
  const [title, setTitle] = useState(initialBook?.title || "");
  const [author, setAuthor] = useState(initialBook?.author || "");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({ title: title.trim(), author: author.trim() });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialBook ? "Edit Book" : "Add Book"}
      maxWidth="max-w-sm"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Book Title
          <input
            type="text"
            required
            autoFocus
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Fast Track Objective Arithmetic"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
          />
        </label>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Author (optional)
          <input
            type="text"
            maxLength={120}
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="e.g. Rajesh Verma"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
          />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : initialBook ? "Save" : "Add Book"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ChapterFormModal({ open, initialChapter, label, onClose, onSave }) {
  const [title, setTitle] = useState(initialChapter?.title || "");
  const [notes, setNotes] = useState(initialChapter?.notes || "");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({ title: title.trim(), notes: notes.trim() });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={label} maxWidth="max-w-sm">
      <form onSubmit={handleSubmit} className="space-y-3">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Title
          <input
            type="text"
            required
            autoFocus
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Chapter 1: Number System"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
          />
        </label>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Notes (optional)
          <textarea
            rows={2}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Key takeaways or page numbers..."
            className="mt-1 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
          />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : initialChapter ? "Save" : "Add"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function BulkChaptersModal({ open, existingChapters, onClose, onImport }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const preview = useMemo(
    () => parseBulkChapterLines(text, existingChapters),
    [text, existingChapters]
  );

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (preview.entries.length === 0 || saving) return;
    setSaving(true);
    try {
      await onImport(preview.entries);
      setText("");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Bulk Add Chapters" maxWidth="max-w-sm">
      <form onSubmit={handleSubmit} className="space-y-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Paste one chapter name per line. Duplicates are automatically skipped.
        </p>
        <textarea
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"Chapter 1: Number System\nChapter 2: Percentage\nChapter 3: Ratio & Proportion"}
          className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
        />
        <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          {preview.entries.length} ready to add
          {preview.duplicateCount > 0
            ? ` · ${preview.duplicateCount} duplicate(s) skipped`
            : ""}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || preview.entries.length === 0}
            className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Adding..." : `Add ${preview.entries.length}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function BookChaptersPanel({ userId, book, refreshTrigger, onError }) {
  const { items: chapters, loading, error } = useTrackerChaptersForBook(
    userId,
    book.id,
    true,
    refreshTrigger
  );
  const [chapterModal, setChapterModal] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [expandedNotesId, setExpandedNotesId] = useState(null);
  const [deleteChapterTarget, setDeleteChapterTarget] = useState(null);

  const progress = useMemo(() => computeBookProgress(chapters), [chapters]);

  const { topLevel, childrenByParent } = useMemo(() => {
    const parents = [];
    const childMap = new Map();
    for (const chap of chapters) {
      if (chap.parentChapterId) {
        const list = childMap.get(chap.parentChapterId) || [];
        list.push(chap);
        childMap.set(chap.parentChapterId, list);
      } else {
        parents.push(chap);
      }
    }
    return { topLevel: parents, childrenByParent: childMap };
  }, [chapters]);

  const runAction = async (fn) => {
    try {
      await fn();
    } catch (err) {
      onError?.(err?.message || "Failed to update chapter.");
    }
  };

  const handleSaveChapter = async (data) => {
    if (chapterModal?.mode === "edit" && chapterModal.chapter) {
      await runAction(() =>
        updateTrackerChapter(userId, chapterModal.chapter.id, data)
      );
    } else {
      await runAction(() =>
        createTrackerChapter(userId, {
          bookId: book.id,
          parentChapterId: chapterModal?.parentChapterId || null,
          title: data.title,
          notes: data.notes,
          order: chapters.length,
        })
      );
    }
  };

  const handleMove = (list, idx, dir) => {
    const swap = buildTrackerOrderSwap(list, idx, dir);
    if (!swap) return;
    setOpenMenuId(null);
    runAction(() => swapTrackerOrder(userId, TRACKER_COLLECTIONS.chapters, swap));
  };

  const renderChapterRow = (chap, list, idx, isChild = false) => {
    const children = isChild ? [] : childrenByParent.get(chap.id) || [];
    const isParentHeading = children.length > 0;
    const menuOpen = openMenuId === chap.id;
    const notesOpen = expandedNotesId === chap.id;

    return (
      <div
        key={chap.id}
        className={`rounded-xl border border-slate-200/80 bg-white dark:border-white/10 dark:bg-[#161920] ${
          isChild ? "ml-5 mt-1.5" : ""
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-2.5 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {!isParentHeading ? (
              <button
                type="button"
                onClick={() =>
                  runAction(() =>
                    updateTrackerChapter(userId, chap.id, {
                      completed: !chap.completed,
                    })
                  )
                }
                aria-label={
                  chap.completed
                    ? `Mark ${chap.title} unread`
                    : `Mark ${chap.title} completed`
                }
                className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition ${
                  chap.completed
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-300 dark:border-white/20"
                }`}
              >
                {chap.completed && <Check className="h-3 w-3" />}
              </button>
            ) : (
              <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-500/70" />
            )}

            <span
              className={`min-w-0 flex-1 truncate text-xs ${
                isParentHeading
                  ? "font-semibold text-slate-800 dark:text-slate-100"
                  : chap.completed
                  ? "font-medium text-slate-400 line-through"
                  : "font-medium text-slate-800 dark:text-slate-200"
              }`}
            >
              {chap.title}
            </span>
          </div>

          <div className="relative flex shrink-0 items-center gap-0.5">
            {!isParentHeading && (
              <button
                type="button"
                onClick={() =>
                  runAction(() =>
                    updateTrackerChapter(userId, chap.id, {
                      revised: !chap.revised,
                    })
                  )
                }
                title={chap.revised ? "Revised" : "Mark revised"}
                aria-label={chap.revised ? "Unmark revised" : "Mark revised"}
                className={`rounded-lg p-1 transition ${
                  chap.revised
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            {chap.notes && (
              <button
                type="button"
                onClick={() => setExpandedNotesId(notesOpen ? null : chap.id)}
                aria-label="Toggle notes"
                className="rounded-lg p-1 text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
              >
                <FileText className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpenMenuId(menuOpen ? null : chap.id)}
              aria-label={`Options for ${chap.title}`}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <MoreVertical className="h-3.5 w-3.5" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-7 z-20 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-white/10 dark:bg-[#1a1e28]">
                {!isChild && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      setChapterModal({
                        mode: "create",
                        parentChapterId: chap.id,
                      });
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Subtopic</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenuId(null);
                    setChapterModal({ mode: "edit", chapter: chap });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(list, idx, -1)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span>Move Up</span>
                </button>
                <button
                  type="button"
                  disabled={idx === list.length - 1}
                  onClick={() => handleMove(list, idx, 1)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                  <span>Move Down</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenuId(null);
                    setDeleteChapterTarget(chap);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {notesOpen && chap.notes && (
          <p className="mx-2.5 mb-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:bg-white/[0.04] dark:text-slate-300">
            {chap.notes}
          </p>
        )}

        {children.length > 0 && (
          <div className="space-y-1.5 border-t border-slate-100 px-2 pb-2 pt-1.5 dark:border-white/[0.06]">
            {children.map((child, cIdx) =>
              renderChapterRow(child, children, cIdx, true)
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2.5 border-t border-slate-100 bg-slate-50/60 p-2.5 dark:border-white/[0.06] dark:bg-[#11141c]">
      {/* Progress bar computed from leaf checklist items only */}
      <div className="space-y-1 px-0.5">
        <div className="flex items-center justify-between text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          <span>
            {progress.completed}/{progress.total} completed
            {progress.revised > 0 ? ` · ${progress.revised} revised` : ""}
          </span>
          <strong className="text-indigo-600 dark:text-indigo-400">
            {progress.pct !== null ? `${progress.pct}%` : "N/A"}
          </strong>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-400"
            style={{ width: `${progress.pct ?? 0}%` }}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() =>
            setChapterModal({ mode: "create", parentChapterId: null })
          }
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3 w-3" />
          <span>Add Chapter</span>
        </button>
        <button
          type="button"
          onClick={() => setBulkOpen(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#161920] dark:text-slate-200"
        >
          <ListPlus className="h-3 w-3" />
          <span>Bulk Add</span>
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}

      {loading && chapters.length === 0 ? (
        <div className="h-14 animate-pulse rounded-xl border border-slate-200/70 bg-white dark:border-white/10 dark:bg-[#161920]" />
      ) : topLevel.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400 dark:border-white/10">
          No chapters yet. Add one or paste a list with Bulk Add.
        </p>
      ) : (
        <div className="space-y-2">
          {topLevel.map((chap, idx) =>
            renderChapterRow(chap, topLevel, idx, false)
          )}
        </div>
      )}

      {chapterModal && (
        <ChapterFormModal
          open
          initialChapter={
            chapterModal.mode === "edit" ? chapterModal.chapter : null
          }
          label={
            chapterModal.mode === "edit"
              ? "Edit Chapter"
              : chapterModal.parentChapterId
              ? "Add Subtopic"
              : "Add Chapter"
          }
          onClose={() => setChapterModal(null)}
          onSave={handleSaveChapter}
        />
      )}

      <BulkChaptersModal
        open={bulkOpen}
        existingChapters={chapters}
        onClose={() => setBulkOpen(false)}
        onImport={(entries) =>
          runAction(() =>
            bulkAddTrackerChapters(userId, book.id, entries, chapters.length)
          )
        }
      />

      {deleteChapterTarget && (
        <TrackerDialog
          open
          onClose={() => setDeleteChapterTarget(null)}
          title={
            deleteChapterTarget.parentChapterId
              ? "Delete Subtopic"
              : "Delete Chapter"
          }
          footer={
            <>
              <button
                type="button"
                onClick={() => setDeleteChapterTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = deleteChapterTarget;
                  setDeleteChapterTarget(null);
                  runAction(() =>
                    updateTrackerChapter(userId, target.id, { archived: true })
                  );
                }}
                className="flex-1 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Delete
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Delete{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {deleteChapterTarget.title}
            </span>
            ? It will be removed from your active list and excluded from progress
            counts.
          </p>
        </TrackerDialog>
      )}
    </div>
  );
}

export default function MyBooksTab({ userId, refreshTrigger = 0 }) {
  const { items: books, loading, fromCache, hasPendingWrites, error } =
    useTrackerBooks(userId, Boolean(userId), refreshTrigger);
  const [openBookId, setOpenBookId] = useState(null);
  const [bookModal, setBookModal] = useState(null);
  const [menuBookId, setMenuBookId] = useState(null);
  const [deleteBookTarget, setDeleteBookTarget] = useState(null);
  const [actionError, setActionError] = useState("");

  const runAction = async (fn) => {
    setActionError("");
    try {
      await fn();
    } catch (err) {
      setActionError(err?.message || "Action failed.");
    }
  };

  const handleSaveBook = async (data) => {
    if (bookModal?.mode === "edit" && bookModal.book) {
      await runAction(() =>
        updateTrackerBook(userId, bookModal.book.id, data)
      );
    } else {
      await runAction(() =>
        createTrackerBook(userId, { ...data, order: books.length })
      );
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <BookMarked className="h-3.5 w-3.5 text-indigo-500" />
            <span>My Books ({books.length})</span>
          </span>
          {!loading && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">
              {hasPendingWrites ? "Syncing" : fromCache ? "Cached" : "Synced"}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setBookModal({ mode: "create" })}
          className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Book</span>
        </button>
      </div>

      {(error || actionError) && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {actionError || error}
        </p>
      )}

      {loading && books.length === 0 ? (
        <div className="h-20 animate-pulse rounded-2xl border border-slate-200/70 bg-white dark:border-white/10 dark:bg-[#161920]" />
      ) : books.length === 0 ? (
        <EmptyState
          icon={BookMarked}
          title="No books yet"
          description="Add any book to track chapter reading, revisions, and notes."
          actionLabel="Add Book"
          onAction={() => setBookModal({ mode: "create" })}
        />
      ) : (
        <div className="space-y-2.5">
          {books.map((book) => {
            const isOpen = openBookId === book.id;
            const menuOpen = menuBookId === book.id;
            return (
              <section
                key={book.id}
                className="overflow-visible rounded-2xl border border-slate-200/90 bg-white dark:border-white/10 dark:bg-[#161920]"
              >
                <div className="flex items-center justify-between gap-2 p-3">
                  <button
                    type="button"
                    onClick={() => setOpenBookId(isOpen ? null : book.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {book.title}
                      </p>
                      {book.author && (
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {book.author}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setMenuBookId(menuOpen ? null : book.id)}
                      aria-label={`Options for ${book.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>
                    {menuOpen && (
                      <div className="absolute right-0 top-8 z-20 w-32 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-white/10 dark:bg-[#1a1e28]">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuBookId(null);
                            setBookModal({ mode: "edit", book });
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuBookId(null);
                            setDeleteBookTarget(book);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <BookChaptersPanel
                    userId={userId}
                    book={book}
                    refreshTrigger={refreshTrigger}
                    onError={setActionError}
                  />
                )}
              </section>
            );
          })}
        </div>
      )}

      {bookModal && (
        <BookFormModal
          open
          initialBook={bookModal.mode === "edit" ? bookModal.book : null}
          onClose={() => setBookModal(null)}
          onSave={handleSaveBook}
        />
      )}

      {deleteBookTarget && (
        <TrackerDialog
          open
          onClose={() => setDeleteBookTarget(null)}
          title="Delete Book"
          footer={
            <>
              <button
                type="button"
                onClick={() => setDeleteBookTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = deleteBookTarget;
                  setDeleteBookTarget(null);
                  if (openBookId === target.id) setOpenBookId(null);
                  runAction(() =>
                    updateTrackerBook(userId, target.id, { archived: true })
                  );
                }}
                className="flex-1 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Delete
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Delete{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {deleteBookTarget.title}
            </span>
            ? All associated chapters and subtopics under this book will also
            disappear from your active list and progress counts.
          </p>
        </TrackerDialog>
      )}
    </div>
  );
}
