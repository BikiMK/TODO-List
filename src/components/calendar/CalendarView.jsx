"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Archive,
  Calendar as CalendarIcon,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useTaskHistory } from "@/hooks/useTaskHistory";
import { PRIORITY_CONFIG } from "@/lib/constants";
import {
  DEFAULT_TIMEZONE,
  enumerateDateKeys,
  formatFullDateLabel,
  getDateKeyInTimezone,
  getMondayWeekdayIndex,
  getMonthBounds,
  getWeekBounds,
  shiftDateKey,
} from "@/utils/date";
import { buildDailySummaryMap } from "@/utils/analytics";
import { classifyTaskForCalendarDate } from "@/utils/history";
import { sortTasks } from "@/utils/stats";
import EmptyState from "@/components/ui/EmptyState";

const MONTH_OPTIONS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_TASKS_PAGE_SIZE = 15;

function getStatusBadgeMeta(status) {
  switch (status.badge) {
    case "completed_on_time":
      return {
        label: "Completed on time",
        Icon: CheckCircle2,
        cls: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      };
    case "completed_late":
      return {
        label: "Completed late",
        Icon: Clock,
        cls: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      };
    case "overdue":
      return {
        label: "Overdue",
        Icon: AlertCircle,
        cls: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
      };
    default:
      return {
        label: "Incomplete",
        Icon: Circle,
        cls: "border-slate-300/80 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300",
      };
  }
}

export default function CalendarView({
  userId,
  liveTasks = [],
  categories = [],
  subjects = [],
  timezone = DEFAULT_TIMEZONE,
  onToggleComplete,
  onEditTask,
  onArchiveTask,
  onUnarchiveTask,
  onDeleteTask,
  onOpenNewTaskForDate,
  refreshTrigger = 0,
}) {
  const todayKey = getDateKeyInTimezone(new Date(), timezone);
  const [todayYear, todayMonth] = todayKey.split("-").map(Number);

  const [calendarMode, setCalendarMode] = useState("month"); // "month" | "week"
  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth - 1); // 0-11
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [dayListLimit, setDayListLimit] = useState(DAY_TASKS_PAGE_SIZE);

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

  const monthBounds = useMemo(
    () => getMonthBounds(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const weekBounds = useMemo(
    () => getWeekBounds(selectedDateKey || todayKey),
    [selectedDateKey, todayKey]
  );

  const activeRange = useMemo(() => {
    if (calendarMode === "week") {
      return { startKey: weekBounds.startKey, endKey: weekBounds.endKey };
    }
    return { startKey: monthBounds.startKey, endKey: monthBounds.endKey };
  }, [calendarMode, weekBounds, monthBounds]);

  const history = useTaskHistory({
    userId,
    startKey: activeRange.startKey,
    endKey: activeRange.endKey,
    timeZone: timezone,
    liveTasks,
    includeDailyStats: false,
  });

  const lastRefreshRef = useRef(refreshTrigger);
  const { refresh: refreshHistory } = history;
  useEffect(() => {
    if (refreshTrigger > lastRefreshRef.current) {
      lastRefreshRef.current = refreshTrigger;
      refreshHistory();
    }
  }, [refreshTrigger, refreshHistory]);

  const visibleDayKeys = useMemo(
    () => enumerateDateKeys(activeRange.startKey, activeRange.endKey, 35),
    [activeRange]
  );

  const { summaries, hasReconstructedLegacy } = useMemo(
    () =>
      buildDailySummaryMap({
        tasks: history.tasks,
        dayKeys: visibleDayKeys,
        todayKey,
        timeZone: timezone,
      }),
    [history.tasks, visibleDayKeys, todayKey, timezone]
  );

  const leadingEmptyCells = useMemo(() => {
    if (calendarMode === "week") return 0;
    return getMondayWeekdayIndex(monthBounds.startKey);
  }, [calendarMode, monthBounds.startKey]);

  const selectedDaySummary = summaries.get(selectedDateKey) || {
    dateKey: selectedDateKey,
    planned: 0,
    completedScheduled: 0,
    completedDuringDay: 0,
    completedOnTime: 0,
    completedLate: 0,
    incomplete: 0,
    overdue: 0,
    rescheduledFrom: 0,
    archived: 0,
    completionRate: null,
  };

  const selectedDayTasks = useMemo(() => {
    const relevant = [];
    for (const task of history.tasks) {
      if (task.deletedAt) continue;
      const info = classifyTaskForCalendarDate(
        task,
        selectedDateKey,
        todayKey,
        timezone
      );
      if (
        info.scheduledKey === selectedDateKey ||
        info.completedOnThisDate ||
        info.wasRescheduledFromThisDate
      ) {
        relevant.push({ task, info });
      }
    }
    const sorted = sortTasks(
      relevant.map((r) => r.task),
      "priority",
      timezone
    );
    const infoMap = new Map(relevant.map((r) => [r.task.id, r.info]));
    return sorted.map((task) => ({ task, info: infoMap.get(task.id) }));
  }, [history.tasks, selectedDateKey, todayKey, timezone]);

  const pagedDayTasks = selectedDayTasks.slice(0, dayListLimit);

  const goPrev = () => {
    setDayListLimit(DAY_TASKS_PAGE_SIZE);
    if (calendarMode === "week") {
      const prevWeekDate = shiftDateKey(selectedDateKey, -7);
      const [y, m] = prevWeekDate.split("-").map(Number);
      setSelectedDateKey(prevWeekDate);
      setViewYear(y);
      setViewMonth(m - 1);
      return;
    }
    let nextMonth = viewMonth - 1;
    let nextYear = viewYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    }
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    setSelectedDateKey(getMonthBounds(nextYear, nextMonth).startKey);
  };

  const goNext = () => {
    setDayListLimit(DAY_TASKS_PAGE_SIZE);
    if (calendarMode === "week") {
      const nextWeekDate = shiftDateKey(selectedDateKey, 7);
      const [y, m] = nextWeekDate.split("-").map(Number);
      setSelectedDateKey(nextWeekDate);
      setViewYear(y);
      setViewMonth(m - 1);
      return;
    }
    let nextMonth = viewMonth + 1;
    let nextYear = viewYear;
    if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    setSelectedDateKey(getMonthBounds(nextYear, nextMonth).startKey);
  };

  const goToday = () => {
    setDayListLimit(DAY_TASKS_PAGE_SIZE);
    setViewYear(todayYear);
    setViewMonth(todayMonth - 1);
    setSelectedDateKey(todayKey);
  };

  const handleSelectDate = (dateKey) => {
    setSelectedDateKey(dateKey);
    setDayListLimit(DAY_TASKS_PAGE_SIZE);
    const [y, m] = dateKey.split("-").map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
  };

  const yearOptions = [];
  for (let y = todayYear - 5; y <= todayYear + 5; y += 1) {
    yearOptions.push(y);
  }

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Calendar &amp; Task History
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Explore scheduled, completed, late, rescheduled, and upcoming tasks by date ({timezone}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#161920]">
            {[
              { id: "month", label: "Month" },
              { id: "week", label: "Week" },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setCalendarMode(mode.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  calendarMode === mode.id
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onOpenNewTaskForDate(selectedDateKey)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {history.error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          <span>{history.error}</span>
          <button
            type="button"
            onClick={history.refresh}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Calendar Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 dark:border-white/10 dark:bg-[#161920]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goPrev}
            aria-label={calendarMode === "week" ? "Previous week" : "Previous month"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
          >
            Today
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label={calendarMode === "week" ? "Next week" : "Next month"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Select month"
            value={viewMonth}
            onChange={(e) => {
              const nextM = Number(e.target.value);
              setViewMonth(nextM);
              setSelectedDateKey(getMonthBounds(viewYear, nextM).startKey);
              setDayListLimit(DAY_TASKS_PAGE_SIZE);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
          >
            {MONTH_OPTIONS.map((label, idx) => (
              <option key={label} value={idx}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="Select year"
            value={viewYear}
            onChange={(e) => {
              const nextY = Number(e.target.value);
              setViewYear(nextY);
              setSelectedDateKey(getMonthBounds(nextY, viewMonth).startKey);
              setDayListLimit(DAY_TASKS_PAGE_SIZE);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={history.refresh}
            title="Refresh calendar data"
            aria-label="Refresh calendar data"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${history.loading ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Main Split: Calendar Grid + Selected Date Details */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 dark:border-white/10 dark:bg-[#161920] sm:p-4 lg:col-span-7">
          <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {WEEKDAY_HEADERS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: leadingEmptyCells }).map((_, idx) => (
              <div key={`empty-${idx}`} className="min-h-[62px] sm:min-h-[72px]" />
            ))}

            {visibleDayKeys.map((dateKey) => {
              const summary = summaries.get(dateKey);
              const dayNum = Number(dateKey.slice(8, 10));
              const isToday = dateKey === todayKey;
              const isSelected = dateKey === selectedDateKey;
              const planned = summary?.planned || 0;
              const completed = summary?.completedScheduled || 0;
              const overdue = summary?.overdue || 0;
              const rate =
                summary && summary.completionRate !== null
                  ? Math.round(summary.completionRate)
                  : null;

              let indicatorColor = "bg-slate-300 dark:bg-slate-600";
              let IndicatorIcon = Minus;
              if (planned === 0) {
                indicatorColor = "text-slate-400";
                IndicatorIcon = Minus;
              } else if (rate === 100) {
                indicatorColor = "text-emerald-500";
                IndicatorIcon = CheckCircle2;
              } else if (overdue > 0) {
                indicatorColor = "text-rose-500";
                IndicatorIcon = AlertCircle;
              } else {
                indicatorColor = "text-violet-500";
                IndicatorIcon = Clock;
              }

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => handleSelectDate(dateKey)}
                  aria-label={`${formatFullDateLabel(dateKey)}: ${
                    planned > 0
                      ? `${completed} of ${planned} tasks completed (${rate}%)`
                      : "No scheduled tasks"
                  }`}
                  className={`flex min-h-[62px] flex-col justify-between rounded-xl border p-1.5 text-left transition sm:min-h-[72px] sm:p-2 ${
                    isSelected
                      ? "border-violet-500 bg-violet-500/10 ring-1 ring-violet-500/30 dark:border-violet-400 dark:bg-violet-500/15"
                      : isToday
                        ? "border-indigo-400/70 bg-indigo-50/40 dark:border-indigo-500/40 dark:bg-indigo-500/10"
                        : "border-slate-200/70 bg-slate-50/40 hover:border-slate-300 dark:border-white/[0.06] dark:bg-white/[0.02] dark:hover:border-white/15"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        isToday
                          ? "text-indigo-600 dark:text-indigo-300"
                          : "text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      {dayNum}
                    </span>
                    <IndicatorIcon
                      className={`h-3 w-3 shrink-0 ${indicatorColor}`}
                    />
                  </div>

                  {planned > 0 ? (
                    <div className="mt-1 space-y-0.5">
                      <div className="flex items-center justify-between text-[10px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
                        <span>
                          {completed}/{planned}
                        </span>
                        <span className="hidden sm:inline">{rate}%</span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <div
                          className={`android-progress-bar h-full rounded-full ${
                            rate === 100
                              ? "bg-emerald-500"
                              : overdue > 0
                                ? "bg-rose-500"
                                : "bg-violet-500"
                          }`}
                          style={{ width: `${rate}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                      —
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Accessible Legend */}
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-emerald-500" />
              <span>100% done</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-violet-500" />
              <span>In progress</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <AlertCircle className="h-3 w-3 text-rose-500" />
              <span>Has overdue</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Minus className="h-3 w-3 text-slate-400" />
              <span>No scheduled tasks (neutral)</span>
            </span>
          </div>
        </div>

        {/* Selected Date Detail Panel */}
        <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] lg:col-span-5">
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/[0.06]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {formatFullDateLabel(selectedDateKey)}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {selectedDaySummary.planned > 0
                  ? `${selectedDaySummary.completedScheduled}/${selectedDaySummary.planned} scheduled completed (${Math.round(selectedDaySummary.completionRate || 0)}%)`
                  : "No scheduled tasks for this date"}
                {selectedDaySummary.completedDuringDay > 0 &&
                  ` · ${selectedDaySummary.completedDuringDay} completed on this day`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenNewTaskForDate(selectedDateKey)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New</span>
            </button>
          </div>

          {hasReconstructedLegacy && (
            <p className="mt-2.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400">
              Legacy tasks without extended history fields are reconstructed from
              existing <code className="text-[10px]">dueDate</code> and{" "}
              <code className="text-[10px]">completedAt</code> timestamps.
            </p>
          )}

          <div className="mt-3 flex-1 space-y-2 overflow-y-auto">
            {history.loading && selectedDayTasks.length === 0 ? (
              <div className="space-y-2" aria-busy="true">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-white/[0.04]"
                  />
                ))}
              </div>
            ) : selectedDayTasks.length === 0 ? (
              <EmptyState
                icon={CalendarIcon}
                title="No tasks on this date"
                description="Neutral day with no scheduled or completed tasks. Add a task for this date anytime."
                actionLabel="Add Task for Date"
                onAction={() => onOpenNewTaskForDate(selectedDateKey)}
              />
            ) : (
              <>
                {pagedDayTasks.map(({ task, info }) => {
                  const statusMeta = getStatusBadgeMeta(info);
                  const StatusIcon = statusMeta.Icon;
                  const priorityCfg =
                    PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.medium;
                  const category = task.categoryId
                    ? categoryMap.get(task.categoryId)
                    : null;
                  const subject = task.subjectId
                    ? subjectMap.get(task.subjectId)
                    : null;

                  return (
                    <div
                      key={task.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 dark:border-white/10 dark:bg-white/[0.02]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleComplete(task)}
                          className="flex min-w-0 flex-1 items-start gap-2 text-left"
                        >
                          <StatusIcon
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              task.completed
                                ? "text-emerald-500"
                                : info.badge === "overdue"
                                  ? "text-rose-500"
                                  : "text-slate-400"
                            }`}
                          />
                          <span
                            className={`text-xs font-medium break-words ${
                              task.completed
                                ? "text-slate-400 line-through"
                                : "text-slate-900 dark:text-slate-100"
                            }`}
                          >
                            {task.title}
                          </span>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            aria-label={`Edit "${task.title}"`}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {info.isArchived ? (
                            <button
                              type="button"
                              onClick={() => onUnarchiveTask(task.id)}
                              title="Unarchive task"
                              aria-label={`Unarchive "${task.title}"`}
                              className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                            >
                              <Archive className="h-3.5 w-3.5 text-violet-500" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onArchiveTask(task.id)}
                              title="Archive task (preserve history)"
                              aria-label={`Archive "${task.title}"`}
                              className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task)}
                            aria-label={`Delete "${task.title}"`}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${statusMeta.cls}`}
                        >
                          <StatusIcon className="h-2.5 w-2.5" />
                          <span>{statusMeta.label}</span>
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${priorityCfg.badgeClass}`}
                        >
                          {priorityCfg.label}
                        </span>

                        {info.isRescheduled && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-violet-500/25 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                            <CalendarClock className="h-2.5 w-2.5" />
                            <span>
                              {info.wasRescheduledFromThisDate
                                ? `Rescheduled → ${info.scheduledKey || "unscheduled"}`
                                : `Rescheduled from ${info.originalKey}`}
                            </span>
                          </span>
                        )}

                        {info.isArchived && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-slate-300/80 bg-slate-200/60 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-300">
                            <Archive className="h-2.5 w-2.5" />
                            <span>Archived</span>
                          </span>
                        )}

                        {category && (
                          <span className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-white/10 dark:text-slate-300">
                            {category.name}
                          </span>
                        )}

                        {subject && (
                          <span className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-white/10 dark:text-slate-300">
                            {subject.name}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {selectedDayTasks.length > dayListLimit && (
                  <button
                    type="button"
                    onClick={() =>
                      setDayListLimit((prev) => prev + DAY_TASKS_PAGE_SIZE)
                    }
                    className="w-full rounded-xl border border-slate-200 py-2 text-xs font-medium text-indigo-600 hover:bg-slate-50 dark:border-white/10 dark:text-indigo-400 dark:hover:bg-white/5"
                  >
                    Show more ({selectedDayTasks.length - dayListLimit} remaining)
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
