"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  CheckCircle2,
  Filter,
  Inbox,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";
import TaskCard from "./TaskCard";
import EmptyState from "@/components/ui/EmptyState";
import { DEFAULT_TIMEZONE, classifyTaskSchedule } from "@/utils/date";
import { sortTasks } from "@/utils/stats";
import { fetchCompletedTasksPage } from "@/services/firestoreService";

export default function TaskListView({
  sectionId,
  userId = null,
  title,
  subtitle,
  tasks = [],
  categories = [],
  subjects = [],
  searchQuery = "",
  onSearchChange,
  timezone = DEFAULT_TIMEZONE,
  recentlyAddedTaskId = null,
  exitingTaskId = null,
  onToggleComplete,
  onToggleSubtask,
  onEditTask,
  onDeleteTask,
  onOpenNewTask,
}) {
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("dueDate");
  const [olderCompleted, setOlderCompleted] = useState([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [olderError, setOlderError] = useState("");
  const cursorDocRef = useRef(null);

  const handleLoadOlderCompleted = useCallback(async () => {
    if (!userId || loadingOlder || !hasMoreOlder) return;
    setLoadingOlder(true);
    setOlderError("");
    try {
      const page = await fetchCompletedTasksPage(
        userId,
        25,
        cursorDocRef.current
      );
      cursorDocRef.current = page.lastDoc;
      setHasMoreOlder(page.hasMore);
      setOlderCompleted((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        const next = [...prev];
        for (const item of page.items) {
          if (!item.deletedAt && !seen.has(item.id)) {
            seen.add(item.id);
            next.push(item);
          }
        }
        return next;
      });
    } catch (err) {
      setOlderError(err?.message || "Failed to load older completed tasks.");
    } finally {
      setLoadingOlder(false);
    }
  }, [userId, loadingOlder, hasMoreOlder]);

  const combinedTasks = useMemo(() => {
    if (sectionId !== "completed" || olderCompleted.length === 0) {
      return tasks;
    }
    const seen = new Set(tasks.map((t) => t.id));
    const merged = [...tasks];
    for (const item of olderCompleted) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }, [sectionId, tasks, olderCompleted]);

  const categoryMap = useMemo(() => {
    const map = new Map();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const subjectMap = useMemo(() => {
    const map = new Map();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const filteredTasks = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();

    const base = combinedTasks.filter((task) => {
      const { isToday, isUpcoming, isOverdue } = classifyTaskSchedule(
        task,
        timezone
      );

      // Section filtering
      if (sectionId === "today" && !isToday) return false;
      if (sectionId === "upcoming" && !isUpcoming) return false;
      if (sectionId === "overdue" && !isOverdue) return false;
      if (sectionId === "completed" && !task.completed) return false;

      // Status filter (useful in All Tasks or Today)
      if (sectionId !== "completed" && sectionId !== "overdue") {
        if (statusFilter === "pending" && task.completed) return false;
        if (statusFilter === "completed" && !task.completed) return false;
      }

      // Priority / Category / Subject filters
      if (priorityFilter !== "all" && task.priority !== priorityFilter) {
        return false;
      }
      if (categoryFilter !== "all") {
        if (categoryFilter === "none" && task.categoryId) return false;
        if (categoryFilter !== "none" && task.categoryId !== categoryFilter) {
          return false;
        }
      }
      if (subjectFilter !== "all") {
        if (subjectFilter === "none" && task.subjectId) return false;
        if (subjectFilter !== "none" && task.subjectId !== subjectFilter) {
          return false;
        }
      }

      // Search query
      if (queryLower) {
        const titleMatch = (task.title || "").toLowerCase().includes(queryLower);
        const descMatch = (task.description || "")
          .toLowerCase()
          .includes(queryLower);
        const subMatch = (task.subtasks || []).some((s) =>
          (s.title || "").toLowerCase().includes(queryLower)
        );
        if (!titleMatch && !descMatch && !subMatch) return false;
      }

      return true;
    });

    return sortTasks(base, sortBy, timezone);
  }, [
    combinedTasks,
    sectionId,
    timezone,
    statusFilter,
    priorityFilter,
    categoryFilter,
    subjectFilter,
    searchQuery,
    sortBy,
  ]);

  const hasActiveFilters =
    priorityFilter !== "all" ||
    categoryFilter !== "all" ||
    subjectFilter !== "all" ||
    statusFilter !== "all" ||
    Boolean(searchQuery.trim());

  const resetFilters = () => {
    setPriorityFilter("all");
    setCategoryFilter("all");
    setSubjectFilter("all");
    setStatusFilter("all");
    if (onSearchChange) onSearchChange("");
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenNewTask}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Task</span>
        </button>
      </div>

      {/* Mobile search input */}
      <div className="relative sm:hidden">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search tasks..."
          className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#161920] dark:text-slate-100"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Filter & Sort toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-2.5 dark:border-white/10 dark:bg-[#161920]">
        <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Filter className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Filter:</span>
        </div>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
        >
          <option value="all">All priorities</option>
          <option value="high">High priority</option>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
        </select>

        {sectionId !== "completed" && sectionId !== "overdue" && (
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending only</option>
            <option value="completed">Completed only</option>
          </select>
        )}

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
        >
          <option value="all">All categories</option>
          <option value="none">Uncategorized</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
        >
          <option value="all">All subjects</option>
          <option value="none">Personal (no subject)</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-1.5">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
            >
              Reset
            </button>
          )}
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 dark:border-white/10 dark:bg-white/[0.04]">
            <ArrowUpDown className="h-3 w-3 text-slate-400" />
            <select
              aria-label="Sort tasks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent text-xs text-slate-700 outline-none dark:text-slate-200"
            >
              <option value="dueDate">Deadline</option>
              <option value="priority">Priority</option>
              <option value="createdAt">Created date</option>
            </select>
          </div>
        </div>
      </div>

      {/* Task list */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={sectionId === "completed" ? CheckCircle2 : Inbox}
          title={
            hasActiveFilters
              ? "No tasks match your filters"
              : sectionId === "overdue"
                ? "You're all caught up!"
                : "No tasks here yet"
          }
          description={
            hasActiveFilters
              ? "Try clearing your search or changing the priority/category filters."
              : sectionId === "overdue"
                ? "No overdue tasks right now. Great job staying on track."
                : "Create a task with a deadline, priority, or subtasks to get started."
          }
          actionLabel={hasActiveFilters ? "Clear filters" : "Create Task"}
          onAction={hasActiveFilters ? resetFilters : onOpenNewTask}
        />
      ) : (
        <div className="space-y-2.5">
          {filteredTasks.map((task) => (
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
          ))}

          {sectionId === "completed" && userId && (hasMoreOlder || olderError) && (
            <div className="flex flex-col items-center gap-2 pt-2">
              {olderError && (
                <p className="text-xs text-rose-500 dark:text-rose-400">
                  {olderError}
                </p>
              )}
              {hasMoreOlder && (
                <button
                  type="button"
                  onClick={handleLoadOlderCompleted}
                  disabled={loadingOlder}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-white/10 dark:bg-[#161920] dark:text-slate-200 dark:hover:bg-white/5"
                >
                  {loadingOlder && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {loadingOlder
                      ? "Loading older completed history..."
                      : "Load older completed history"}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
