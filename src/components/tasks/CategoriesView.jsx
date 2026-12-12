"use client";

import { useMemo, useState } from "react";
import { FolderKanban, Pencil, Plus, Trash2 } from "lucide-react";
import { COLOR_SWATCHES } from "@/lib/constants";
import EmptyState from "@/components/ui/EmptyState";
import TaskCard from "./TaskCard";
import { sortTasks } from "@/utils/stats";

export default function CategoriesView({
  categories = [],
  tasks = [],
  subjects = [],
  timezone,
  recentlyAddedTaskId = null,
  exitingTaskId = null,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
  onToggleComplete,
  onToggleSubtask,
  onEditTask,
  onDeleteTask,
  onOpenNewTaskForCategory,
}) {
  const [selectedId, setSelectedId] = useState("all");
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const subjectMap = useMemo(() => {
    const map = new Map();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const categoryMap = useMemo(() => {
    const map = new Map();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const statsByCategory = useMemo(() => {
    const stats = new Map();
    categories.forEach((c) => stats.set(c.id, { total: 0, completed: 0 }));
    tasks.forEach((t) => {
      if (t.categoryId && stats.has(t.categoryId)) {
        const entry = stats.get(t.categoryId);
        entry.total += 1;
        if (t.completed) entry.completed += 1;
      }
    });
    return stats;
  }, [categories, tasks]);

  const filteredTasks = useMemo(() => {
    const list =
      selectedId === "all"
        ? tasks
        : selectedId === "none"
          ? tasks.filter((t) => !t.categoryId)
          : tasks.filter((t) => t.categoryId === selectedId);
    return sortTasks(list, "dueDate", timezone);
  }, [tasks, selectedId, timezone]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Category name is required.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      if (editingId) {
        await onEditCategory(editingId, { name: name.trim(), color });
        setEditingId(null);
      } else {
        await onAddCategory({ name: name.trim(), color });
      }
      setName("");
      setColor(COLOR_SWATCHES[0]);
    } catch (err) {
      setError(err?.message || "Failed to save category.");
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (cat) => {
    setEditingId(cat.id);
    setName(cat.name);
    setColor(cat.color || COLOR_SWATCHES[0]);
    setError("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Categories
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Group personal, work, and academic tasks with custom color-coded categories.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onOpenNewTaskForCategory(
              selectedId !== "all" && selectedId !== "none" ? selectedId : null
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Task</span>
        </button>
      </div>

      {/* Create / Edit Category Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="category-name-input"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {editingId ? "Edit Category" : "New Category"}
            </label>
            <input
              id="category-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Personal, Health, Assignments, Finance..."
              maxLength={80}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-white/10 dark:bg-[#101319] dark:text-slate-100"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Color
            </span>
            <div className="flex items-center gap-1.5">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={`Select color ${swatch}`}
                  className={`h-6 w-6 rounded-full transition ${
                    color === swatch
                      ? "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-[#161920]"
                      : "opacity-80 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setName("");
                }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{editingId ? "Update" : "Create"}</span>
            </button>
          </div>
        </div>
        {error && (
          <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
      </form>

      {/* Category chips / cards */}
      {categories.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No categories created yet"
          description="Create custom categories like Personal, Work, Errands, or Exam Prep above."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => {
            const st = statsByCategory.get(cat.id) || { total: 0, completed: 0 };
            const pct = st.total > 0 ? Math.round((st.completed / st.total) * 100) : 0;
            const active = selectedId === cat.id;

            return (
              <div
                key={cat.id}
                onClick={() => setSelectedId(active ? "all" : cat.id)}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  active
                    ? "border-indigo-500 bg-indigo-50/40 dark:border-indigo-400/60 dark:bg-indigo-500/10"
                    : "border-slate-200/80 bg-white hover:border-slate-300 dark:border-white/10 dark:bg-[#161920] dark:hover:border-white/20"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color || "#6366f1" }}
                    />
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {cat.name}
                    </span>
                  </div>
                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => startEdit(cat)}
                      aria-label={`Edit category ${cat.name}`}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat)}
                      aria-label={`Delete category ${cat.name}`}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {st.completed}/{st.total} tasks completed
                  </span>
                  <span className="font-semibold tabular-nums">{pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <div
                    className="android-progress-bar h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: cat.color || "#6366f1",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tasks in selected category */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {selectedId === "all"
              ? "All Tasks Across Categories"
              : `${categoryMap.get(selectedId)?.name || "Category"} Tasks`}
          </h3>
          {selectedId !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedId("all")}
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Show all
            </button>
          )}
        </div>

        {filteredTasks.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No tasks in this category"
            description="Assign tasks to this category to organize your workflow."
            actionLabel="Add Task"
            onAction={() =>
              onOpenNewTaskForCategory(
                selectedId !== "all" && selectedId !== "none" ? selectedId : null
              )
            }
          />
        ) : (
          filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              category={task.categoryId ? categoryMap.get(task.categoryId) : null}
              subject={task.subjectId ? subjectMap.get(task.subjectId) : null}
              timezone={timezone}
              isNew={task.id === recentlyAddedTaskId}
              isExiting={task.id === exitingTaskId}
              onToggleComplete={onToggleComplete}
              onToggleSubtask={onToggleSubtask}
              onEdit={onEditTask}
              onDelete={onDeleteTask}
            />
          ))
        )}
      </div>
    </div>
  );
}
