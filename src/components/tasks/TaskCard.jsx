"use client";

import { useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Flag,
  Folder,
  Pencil,
  Trash2,
} from "lucide-react";
import { PRIORITY_CONFIG } from "@/lib/constants";
import {
  DEFAULT_TIMEZONE,
  classifyTaskSchedule,
  formatDueDateLabel,
} from "@/utils/date";
import { getSubtaskProgress } from "@/utils/stats";

export default function TaskCard({
  task,
  category,
  subject,
  timezone = DEFAULT_TIMEZONE,
  isNew = false,
  isExiting = false,
  onToggleComplete,
  onToggleSubtask,
  onEdit,
  onDelete,
}) {
  const [subtasksExpanded, setSubtasksExpanded] = useState(false);

  const priorityCfg = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.medium;
  const { dueKey, isToday, isOverdue } = classifyTaskSchedule(task, timezone);
  const subProgress = getSubtaskProgress(task.subtasks);

  return (
    <article
      className={`group rounded-2xl border bg-white p-3.5 transition dark:bg-[#161920] sm:p-4 ${
        isExiting ? "android-task-exit" : isNew ? "android-task-enter" : ""
      } ${
        task.completed
          ? "border-slate-200/70 opacity-75 dark:border-white/[0.06]"
          : isOverdue
            ? "border-rose-300/80 shadow-xs dark:border-rose-500/30"
            : "border-slate-200/90 shadow-xs hover:border-slate-300 dark:border-white/10 dark:hover:border-white/20"
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Completion checkbox */}
        <button
          type="button"
          onClick={() => onToggleComplete(task)}
          aria-label={
            task.completed
              ? `Mark "${task.title}" as incomplete`
              : `Mark "${task.title}" as completed`
          }
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/5"
        >
          <span
            className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
              task.completed
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-slate-300 bg-white group-hover:border-indigo-500 dark:border-slate-600 dark:bg-transparent"
            }`}
          >
            {task.completed && (
              <Check className="android-checkbox-pop h-3.5 w-3.5 stroke-[2.5]" />
            )}
          </span>
        </button>

        {/* Task details */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3
              className={`android-task-title text-sm font-medium leading-snug break-words ${
                task.completed
                  ? "text-slate-400 line-through dark:text-slate-500"
                  : "text-slate-900 dark:text-slate-100"
              }`}
            >
              {task.title}
            </h3>

            {/* Action buttons */}
            <div className="flex shrink-0 items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
              <button
                type="button"
                onClick={() => onEdit(task)}
                aria-label={`Edit "${task.title}"`}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(task)}
                aria-label={`Delete "${task.title}"`}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {task.description && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {task.description}
            </p>
          )}

          {/* Metadata pills */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {/* Priority */}
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${priorityCfg.badgeClass}`}
            >
              <Flag className="h-2.5 w-2.5" />
              <span>{priorityCfg.label}</span>
            </span>

            {/* Due date */}
            {dueKey && (
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  isOverdue
                    ? "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                    : isToday && !task.completed
                      ? "border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                      : "border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                }`}
              >
                {isOverdue ? (
                  <AlertCircle className="h-3 w-3" />
                ) : (
                  <Calendar className="h-3 w-3" />
                )}
                <span>
                  {isOverdue
                    ? `Overdue · ${formatDueDateLabel(dueKey, timezone)}`
                    : formatDueDateLabel(dueKey, timezone)}
                </span>
              </span>
            )}

            {/* Category */}
            {category && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                <Folder
                  className="h-3 w-3"
                  style={{ color: category.color || "#6366f1" }}
                />
                <span>{category.name}</span>
              </span>
            )}

            {/* Subject */}
            {subject && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                <BookOpen
                  className="h-3 w-3"
                  style={{ color: subject.color || "#3b82f6" }}
                />
                <span>{subject.name}</span>
              </span>
            )}

            {/* Pending local write indicator */}
            {task._hasPendingWrites && (
              <span
                title="Saved locally; waiting for Cloud Firestore confirmation."
                className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
              >
                <Clock className="h-3 w-3" />
                <span>Pending sync</span>
              </span>
            )}
          </div>

          {/* Subtasks progress & expandable list */}
          {subProgress.total > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-white/[0.06]">
              <button
                type="button"
                onClick={() => setSubtasksExpanded((prev) => !prev)}
                className="flex w-full items-center justify-between gap-3 text-left text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <span className="inline-flex items-center gap-1 font-medium">
                  {subtasksExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  <span>
                    Subtasks: {subProgress.completed}/{subProgress.total}
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="android-progress-bar h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-400"
                      style={{ width: `${subProgress.percentage}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-[11px] font-semibold tabular-nums">
                    {subProgress.percentage}%
                  </span>
                </div>
              </button>

              {subtasksExpanded && (
                <ul className="mt-2 space-y-1 pl-1">
                  {task.subtasks.map((sub) => (
                    <li key={sub.id}>
                      <button
                        type="button"
                        onClick={() => onToggleSubtask(task, sub.id)}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition hover:bg-slate-50 dark:hover:bg-white/[0.04]"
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
                          className={
                            sub.completed
                              ? "text-slate-400 line-through"
                              : "text-slate-700 dark:text-slate-200"
                          }
                        >
                          {sub.title}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
