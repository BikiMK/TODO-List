"use client";

import { useRef, useState } from "react";
import { Check, Flag, Plus, Trash2 } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { PRIORITY_CONFIG } from "@/lib/constants";
import { DEFAULT_TIMEZONE, getDateKeyInTimezone, shiftDateKey } from "@/utils/date";

function TaskModalForm({
  onClose,
  onSave,
  initialTask,
  defaultDueDate,
  defaultSubjectId,
  defaultCategoryId,
  categories,
  subjects,
  timezone,
}) {
  const [title, setTitle] = useState(initialTask?.title || "");
  const [description, setDescription] = useState(initialTask?.description || "");
  const [priority, setPriority] = useState(initialTask?.priority || "medium");
  const [dueDate, setDueDate] = useState(
    initialTask ? initialTask.dueDate || "" : defaultDueDate || ""
  );
  const [categoryId, setCategoryId] = useState(
    initialTask ? initialTask.categoryId || "" : defaultCategoryId || ""
  );
  const [subjectId, setSubjectId] = useState(
    initialTask ? initialTask.subjectId || "" : defaultSubjectId || ""
  );
  const [subtasks, setSubtasks] = useState(() =>
    Array.isArray(initialTask?.subtasks)
      ? initialTask.subtasks.map((s) => ({ ...s }))
      : []
  );
  const [newSubtask, setNewSubtask] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);

  const todayKey = getDateKeyInTimezone(new Date(), timezone);
  const tomorrowKey = shiftDateKey(todayKey, 1);
  const nextWeekKey = shiftDateKey(todayKey, 7);

  const handleAddSubtask = () => {
    const trimmed = newSubtask.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: trimmed,
        completed: false,
      },
    ]);
    setNewSubtask("");
  };

  const handleToggleSubtask = (id) => {
    setSubtasks((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    );
  };

  const handleRemoveSubtask = (id) => {
    setSubtasks((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || saving) {
      return;
    }
    if (!title.trim()) {
      setError("Please enter a task title.");
      return;
    }

    submittingRef.current = true;
    setError("");
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        priority,
        dueDate: dueDate || null,
        categoryId: categoryId || null,
        subjectId: subjectId || null,
        subtasks,
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Failed to save task.");
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="task-title"
          className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          Title <span className="text-rose-500">*</span>
        </label>
        <input
          id="task-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Revise Linear Algebra eigenvalues & practice 10 problems"
          maxLength={300}
          autoFocus
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-[#101319] dark:text-slate-100"
        />
      </div>

      <div>
        <label
          htmlFor="task-description"
          className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          Description / Notes
        </label>
        <textarea
          id="task-description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add context, links, or study checklist notes..."
          maxLength={5000}
          className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-[#101319] dark:text-slate-100"
        />
      </div>

      {/* Priority & Due Date */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Priority
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {["high", "medium", "low"].map((level) => {
              const cfg = PRIORITY_CONFIG[level];
              const active = priority === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => setPriority(level)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                    active
                      ? cfg.badgeClass + " ring-1 ring-current/25"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5"
                  }`}
                >
                  <Flag className="h-3 w-3" />
                  <span>{cfg.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="task-due-date"
            className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Deadline
          </label>
          <input
            id="task-due-date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-[#101319] dark:text-slate-100"
          />
          <div className="mt-1.5 flex flex-wrap gap-1">
            {[
              { label: "Today", value: todayKey },
              { label: "Tomorrow", value: tomorrowKey },
              { label: "+7d", value: nextWeekKey },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setDueDate(preset.value)}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15"
              >
                {preset.label}
              </button>
            ))}
            {dueDate && (
              <button
                type="button"
                onClick={() => setDueDate("")}
                className="rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Category & Study Subject */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="task-category"
            className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Category (Personal / Work)
          </label>
          <select
            id="task-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-indigo-500 dark:border-white/10 dark:bg-[#101319] dark:text-slate-100"
          >
            <option value="">No category</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="task-subject"
            className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Study Subject (Optional)
          </label>
          <select
            id="task-subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-indigo-500 dark:border-white/10 dark:bg-[#101319] dark:text-slate-100"
          >
            <option value="">None (Personal / General)</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Subtasks */}
      <div>
        <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
          Subtasks ({subtasks.filter((s) => s.completed).length}/{subtasks.length})
        </span>
        <div className="flex gap-2">
          <input
            type="text"
            value={newSubtask}
            onChange={(e) => setNewSubtask(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddSubtask();
              }
            }}
            placeholder="Add a subtask step and press Enter..."
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 dark:border-white/10 dark:bg-[#101319] dark:text-slate-100"
          />
          <button
            type="button"
            onClick={handleAddSubtask}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>

        {subtasks.length > 0 && (
          <ul className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 dark:border-white/10 dark:bg-white/[0.02]">
            {subtasks.map((sub) => (
              <li
                key={sub.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs dark:bg-[#181c25]"
              >
                <button
                  type="button"
                  onClick={() => handleToggleSubtask(sub.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                      sub.completed
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-300 dark:border-slate-600"
                    }`}
                  >
                    {sub.completed && <Check className="h-3 w-3" />}
                  </span>
                  <span
                    className={`truncate ${
                      sub.completed
                        ? "text-slate-400 line-through"
                        : "text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {sub.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveSubtask(sub.id)}
                  aria-label="Remove subtask"
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-white/10">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : initialTask ? "Save Changes" : "Create Task"}
        </button>
      </div>
    </form>
  );
}

export default function TaskModal({
  open,
  onClose,
  onSave,
  initialTask = null,
  defaultDueDate = null,
  defaultSubjectId = null,
  defaultCategoryId = null,
  categories = [],
  subjects = [],
  timezone = DEFAULT_TIMEZONE,
}) {
  const formKey = initialTask
    ? `edit-${initialTask.id}`
    : `new-${defaultDueDate || ""}-${defaultSubjectId || ""}-${defaultCategoryId || ""}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialTask ? "Edit Task" : "Create New Task"}
      subtitle={
        initialTask
          ? "Changes sync automatically across all signed-in devices."
          : "Organize with deadlines, priorities, categories, subjects, and subtasks."
      }
      maxWidth="max-w-xl"
    >
      {open && (
        <TaskModalForm
          key={formKey}
          onClose={onClose}
          onSave={onSave}
          initialTask={initialTask}
          defaultDueDate={defaultDueDate}
          defaultSubjectId={defaultSubjectId}
          defaultCategoryId={defaultCategoryId}
          categories={categories}
          subjects={subjects}
          timezone={timezone}
        />
      )}
    </Modal>
  );
}
