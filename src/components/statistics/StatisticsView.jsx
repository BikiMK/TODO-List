"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@/context/ThemeContext";
import { useTaskHistory } from "@/hooks/useTaskHistory";
import { PRIORITY_CONFIG } from "@/lib/constants";
import {
  DEFAULT_TIMEZONE,
  enumerateDateKeys,
  formatFullDateLabel,
  formatShortDateLabel,
  getDateKeyInTimezone,
  getMonthBounds,
  getWeekBounds,
  getYearBounds,
  shiftDateKey,
} from "@/utils/date";
import { computeAdvancedPeriodStatistics } from "@/utils/analytics";
import { getTaskCompletionTiming, getTaskScheduledDateKey } from "@/utils/history";
import EmptyState from "@/components/ui/EmptyState";

const PERIOD_TABS = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
  { id: "custom", label: "Custom" },
];

const HISTORY_PAGE_SIZE = 20;

function formatGrowthPp(val) {
  if (val === null || val === undefined || Number.isNaN(val)) return "N/A";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val} pp`;
}

function formatGrowthPct(val) {
  if (val === null || val === undefined || Number.isNaN(val)) return "N/A";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val}%`;
}

function getHeatmapColor(day) {
  if (!day || (day.planned === 0 && day.completed === 0)) {
    return "bg-slate-100 dark:bg-white/[0.05]";
  }
  const rate = day.completionRate;
  if (rate === 100 || (day.planned === 0 && day.completed > 0)) {
    return "bg-emerald-500";
  }
  if (rate !== null && rate >= 70) return "bg-violet-500";
  if (rate !== null && rate >= 40) return "bg-indigo-400";
  if (day.completed > 0) return "bg-indigo-300 dark:bg-indigo-500/40";
  return "bg-rose-400/70";
}

export default function StatisticsView({
  userId,
  liveTasks = [],
  categories = [],
  subjects = [],
  timezone = DEFAULT_TIMEZONE,
  refreshTrigger = 0,
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const todayKey = getDateKeyInTimezone(new Date(), timezone);
  const [todayYear, todayMonth] = todayKey.split("-").map(Number);

  const [periodType, setPeriodType] = useState("weekly");
  const [anchorDateKey, setAnchorDateKey] = useState(todayKey);
  const [selectedYear, setSelectedYear] = useState(todayYear);
  const [selectedMonth, setSelectedMonth] = useState(todayMonth - 1);
  const [customStartKey, setCustomStartKey] = useState(
    shiftDateKey(todayKey, -13)
  );
  const [customEndKey, setCustomEndKey] = useState(todayKey);

  // Filters
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [historyLimit, setHistoryLimit] = useState(HISTORY_PAGE_SIZE);

  const { startKey, endKey, prevStartKey, prevEndKey, periodLabel } =
    useMemo(() => {
      if (periodType === "daily") {
        const prev = shiftDateKey(anchorDateKey, -1);
        return {
          startKey: anchorDateKey,
          endKey: anchorDateKey,
          prevStartKey: prev,
          prevEndKey: prev,
          periodLabel: formatFullDateLabel(anchorDateKey),
        };
      }
      if (periodType === "weekly") {
        const cur = getWeekBounds(anchorDateKey);
        const prevAnchor = shiftDateKey(cur.startKey, -7);
        const prev = getWeekBounds(prevAnchor);
        return {
          startKey: cur.startKey,
          endKey: cur.endKey,
          prevStartKey: prev.startKey,
          prevEndKey: prev.endKey,
          periodLabel: `${formatShortDateLabel(cur.startKey)} – ${formatShortDateLabel(cur.endKey)}`,
        };
      }
      if (periodType === "monthly") {
        const cur = getMonthBounds(selectedYear, selectedMonth);
        const prevM = selectedMonth === 0 ? 11 : selectedMonth - 1;
        const prevY = selectedMonth === 0 ? selectedYear - 1 : selectedYear;
        const prev = getMonthBounds(prevY, prevM);
        const label = new Intl.DateTimeFormat("en-US", {
          timeZone: "UTC",
          month: "long",
          year: "numeric",
        }).format(new Date(Date.UTC(selectedYear, selectedMonth, 1)));
        return {
          startKey: cur.startKey,
          endKey: cur.endKey,
          prevStartKey: prev.startKey,
          prevEndKey: prev.endKey,
          periodLabel: label,
        };
      }
      if (periodType === "yearly") {
        const cur = getYearBounds(selectedYear);
        const prev = getYearBounds(selectedYear - 1);
        return {
          startKey: cur.startKey,
          endKey: cur.endKey,
          prevStartKey: prev.startKey,
          prevEndKey: prev.endKey,
          periodLabel: `Year ${selectedYear}`,
        };
      }

      // Custom range
      const validStart =
        customStartKey <= customEndKey ? customStartKey : customEndKey;
      const validEnd =
        customEndKey >= customStartKey ? customEndKey : customStartKey;
      const span = Math.max(1, enumerateDateKeys(validStart, validEnd, 400).length);
      const prevEnd = shiftDateKey(validStart, -1);
      const prevStart = shiftDateKey(prevEnd, -(span - 1));
      return {
        startKey: validStart,
        endKey: validEnd,
        prevStartKey: prevStart,
        prevEndKey: prevEnd,
        periodLabel: `${formatShortDateLabel(validStart)} – ${formatShortDateLabel(validEnd)}`,
      };
    }, [
      periodType,
      anchorDateKey,
      selectedYear,
      selectedMonth,
      customStartKey,
      customEndKey,
    ]);

  const fetchStartKey = prevStartKey || startKey;
  const fetchEndKey = endKey;

  const history = useTaskHistory({
    userId,
    startKey: fetchStartKey,
    endKey: fetchEndKey,
    timeZone: timezone,
    liveTasks,
    includeDailyStats: periodType === "yearly",
  });

  const lastRefreshRef = useRef(refreshTrigger);
  const { refresh: refreshHistory } = history;
  useEffect(() => {
    if (refreshTrigger > lastRefreshRef.current) {
      lastRefreshRef.current = refreshTrigger;
      refreshHistory();
    }
  }, [refreshTrigger, refreshHistory]);

  const stats = useMemo(
    () =>
      computeAdvancedPeriodStatistics({
        tasks: history.tasks,
        subjects,
        categories,
        startKey,
        endKey,
        prevStartKey,
        prevEndKey,
        todayKey,
        periodType,
        timeZone: timezone,
        filters: {
          subjectId: subjectFilter,
          categoryId: categoryFilter,
          priority: priorityFilter,
        },
      }),
    [
      history.tasks,
      subjects,
      categories,
      startKey,
      endKey,
      prevStartKey,
      prevEndKey,
      todayKey,
      periodType,
      timezone,
      subjectFilter,
      categoryFilter,
      priorityFilter,
    ]
  );

  const shiftPeriod = (direction) => {
    setHistoryLimit(HISTORY_PAGE_SIZE);
    if (periodType === "daily") {
      setAnchorDateKey((k) => shiftDateKey(k, direction));
    } else if (periodType === "weekly") {
      setAnchorDateKey((k) => shiftDateKey(k, direction * 7));
    } else if (periodType === "monthly") {
      let nextM = selectedMonth + direction;
      let nextY = selectedYear;
      if (nextM < 0) {
        nextM = 11;
        nextY -= 1;
      } else if (nextM > 11) {
        nextM = 0;
        nextY += 1;
      }
      setSelectedMonth(nextM);
      setSelectedYear(nextY);
    } else if (periodType === "yearly") {
      setSelectedYear((y) => y + direction);
    } else {
      const span = Math.max(
        1,
        enumerateDateKeys(startKey, endKey, 400).length
      );
      setCustomStartKey(shiftDateKey(startKey, direction * span));
      setCustomEndKey(shiftDateKey(endKey, direction * span));
    }
  };

  const resetToCurrent = () => {
    setHistoryLimit(HISTORY_PAGE_SIZE);
    setAnchorDateKey(todayKey);
    setSelectedYear(todayYear);
    setSelectedMonth(todayMonth - 1);
    setCustomStartKey(shiftDateKey(todayKey, -13));
    setCustomEndKey(todayKey);
  };

  const gridStroke = isDark ? "rgba(255,255,255,0.08)" : "#e2e8f0";
  const axisColor = isDark ? "#94a3b8" : "#64748b";
  const tooltipStyle = {
    backgroundColor: isDark ? "#1c2029" : "#ffffff",
    borderColor: isDark ? "rgba(255,255,255,0.12)" : "#e2e8f0",
    borderRadius: "12px",
    fontSize: "12px",
    color: isDark ? "#f1f5f9" : "#0f172a",
  };

  const primaryBarData =
    periodType === "yearly"
      ? stats.monthlyTrend
      : periodType === "monthly"
        ? stats.weeklyTrend
        : stats.dailyTrend;

  const pagedTasks = stats.periodTasks.slice(0, historyLimit);

  return (
    <div className="space-y-6">
      {/* Header & Period Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Advanced Productivity Statistics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Historical performance, on-time vs. late completion, streaks, and growth ({timezone}).
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#161920]">
          {PERIOD_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setPeriodType(tab.id);
                setHistoryLimit(HISTORY_PAGE_SIZE);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                periodType === tab.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period Navigation & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 dark:border-white/10 dark:bg-[#161920]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Previous period"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={resetToCurrent}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
          >
            Current
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Next period"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <span className="ml-1 text-xs font-semibold text-slate-800 dark:text-slate-100">
            {periodLabel}
          </span>

          {stats.isPartialPeriod && (
            <span className="rounded-full border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
              Partial · vs. equivalent elapsed days
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(periodType === "daily" || periodType === "weekly") && (
            <input
              type="date"
              aria-label="Select reference date"
              value={anchorDateKey}
              onChange={(e) => e.target.value && setAnchorDateKey(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
            />
          )}

          {periodType === "custom" && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                aria-label="Custom range start"
                value={customStartKey}
                onChange={(e) => e.target.value && setCustomStartKey(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
              />
              <span className="text-slate-400">→</span>
              <input
                type="date"
                aria-label="Custom range end"
                value={customEndKey}
                onChange={(e) => e.target.value && setCustomEndKey(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
              />
            </div>
          )}

          <select
            aria-label="Filter statistics by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
          >
            <option value="all">All subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter statistics by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter statistics by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
          >
            <option value="all">All priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <button
            type="button"
            onClick={history.refresh}
            aria-label="Refresh statistics"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${history.loading ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {history.error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {history.error}
        </div>
      )}

      {/* Primary KPI & Growth Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Completion Rate</span>
            <BarChart3 className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.completionRate !== null ? `${stats.completionRate}%` : "N/A"}
            </span>
            <span
              className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                stats.completionRateGrowthPp === null
                  ? "text-slate-400"
                  : stats.completionRateGrowthPp >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {stats.completionRateGrowthPp !== null &&
                (stats.completionRateGrowthPp >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                ))}
              {formatGrowthPp(stats.completionRateGrowthPp)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {stats.completedScheduledByEnd}/{stats.plannedTotal} scheduled tasks
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Completed Tasks</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.completedDuringPeriod}
            </span>
            <span
              className={`text-xs font-semibold ${
                stats.completedCountGrowthPct === null
                  ? "text-slate-400"
                  : stats.completedCountGrowthPct >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatGrowthPct(stats.completedCountGrowthPct)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {stats.completedOnTime} on time · {stats.completedLate} late
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Streaks &amp; Consistency</span>
            <Flame className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.currentStreak}d
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              best {stats.longestStreak}d
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {stats.productiveDays} productive days · {stats.averageDailyCompleted}/day avg
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Incomplete &amp; Overdue</span>
            <AlertCircle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.incomplete}
            </span>
            <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {stats.overdue} overdue
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {stats.rescheduled} rescheduled · {stats.archived} archived
          </p>
        </div>
      </div>

      {/* Period Insights Highlights */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <Award className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {periodType === "yearly" ? "Best Month" : "Best Performing Day"}
            </p>
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {periodType === "yearly"
                ? stats.bestMonth
                  ? `${stats.bestMonth.label} (${stats.bestMonth.completed} completed)`
                  : "No completions yet"
                : stats.bestDay
                  ? `${formatShortDateLabel(stats.bestDay.dateKey)} (${stats.bestDay.completed} completed)`
                  : "No completions yet"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Calendar className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Most Productive Weekday
            </p>
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {stats.mostProductiveWeekday
                ? `${stats.mostProductiveWeekday.fullName} (${stats.mostProductiveWeekday.completed} completed)`
                : "N/A"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Activity className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Previous Period Baseline
            </p>
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {stats.hasPrevData
                ? `${stats.prevCompletedDuringPeriod} completed (${stats.prevCompletionRate !== null ? `${stats.prevCompletionRate}%` : "N/A"})`
                : "No previous data (N/A)"}
            </p>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Daily Productivity Line Chart */}
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Daily Productivity Trend
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Tasks completed per day across the selected period
          </p>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line
                  type="monotone"
                  dataKey="completed"
                  name="Completed"
                  stroke="#7c3aed"
                  strokeWidth={2}
                  dot={{ r: 2.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="planned"
                  name="Planned"
                  stroke={isDark ? "#475569" : "#94a3b8"}
                  strokeWidth={1.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Period Completion Bar Chart */}
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {periodType === "yearly"
              ? "Monthly Completion Breakdown"
              : periodType === "monthly"
                ? "Weekly Trends Within Month"
                : "Planned vs. Completed"}
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Aggregate planned and completed counts
          </p>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={primaryBarData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                <XAxis
                  dataKey={periodType === "monthly" ? "shortLabel" : "label"}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="planned" name="Planned" fill={isDark ? "#334155" : "#cbd5e1"} radius={[6, 6, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Overdue Task Trends */}
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Overdue Task Trend
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Unfinished scheduled tasks remaining past their deadline
          </p>
          <div className="h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="overdue"
                  name="Overdue"
                  stroke="#f43f5e"
                  fill="#f43f5e"
                  fillOpacity={0.18}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Completed vs Incomplete Distribution */}
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Completion Timing Distribution
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            On-time vs. late vs. incomplete scheduled tasks
          </p>
          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            <div className="h-44 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.distribution.filter((d) => d.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={66}
                    paddingAngle={2}
                  >
                    {stats.distribution
                      .filter((d) => d.value > 0)
                      .map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 text-xs">
              {stats.distribution.map((item) => (
                <div key={item.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.name}</span>
                  </span>
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Productivity Calendar Heatmap */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Productivity Heatmap
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily completion intensity across the selected period
            </p>
          </div>
          <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
            <span>Neutral</span>
            <span className="h-3 w-3 rounded bg-slate-100 dark:bg-white/[0.05]" />
            <span className="h-3 w-3 rounded bg-indigo-400" />
            <span className="h-3 w-3 rounded bg-violet-500" />
            <span className="h-3 w-3 rounded bg-emerald-500" />
            <span>100%</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {stats.dailyTrend.map((day) => (
            <div
              key={day.dateKey}
              title={`${day.fullDate}: ${day.completed} completed, ${day.planned} planned${
                day.completionRate !== null ? ` (${day.completionRate}%)` : ""
              }`}
              className={`h-3.5 w-3.5 rounded-sm ${getHeatmapColor(day)}`}
            />
          ))}
        </div>
      </div>

      {/* Subject, Category, and Priority Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Subject Progress
          </h3>
          {stats.subjectProgress.length === 0 ? (
            <p className="text-xs text-slate-400">No subject tasks in this period.</p>
          ) : (
            <div className="space-y-3">
              {stats.subjectProgress.map((sub) => (
                <div key={sub.id}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {sub.name}
                    </span>
                    <span className="tabular-nums text-slate-500">
                      {sub.completed}/{sub.total} ({sub.percentage}%)
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                    <div
                      className="android-progress-bar h-full rounded-full"
                      style={{
                        width: `${sub.percentage}%`,
                        backgroundColor: sub.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Category Progress
          </h3>
          {stats.categoryProgress.length === 0 ? (
            <p className="text-xs text-slate-400">No categorized tasks in this period.</p>
          ) : (
            <div className="space-y-3">
              {stats.categoryProgress.map((cat) => (
                <div key={cat.id}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {cat.name}
                    </span>
                    <span className="tabular-nums text-slate-500">
                      {cat.completed}/{cat.total} ({cat.percentage}%)
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                    <div
                      className="android-progress-bar h-full rounded-full"
                      style={{
                        width: `${cat.percentage}%`,
                        backgroundColor: cat.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Priority Completion Analysis
          </h3>
          <div className="space-y-3">
            {stats.priorityBreakdown.map((p) => (
              <div key={p.key}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {PRIORITY_CONFIG[p.key]?.label || p.label}
                  </span>
                  <span className="tabular-nums text-slate-500">
                    {p.completed}/{p.total} ({p.percentage}%)
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <div
                    className="android-progress-bar h-full rounded-full"
                    style={{
                      width: `${p.percentage}%`,
                      backgroundColor: p.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Paginated Historical Task Records */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Period Task Records ({stats.periodTasks.length})
            </h3>
            {stats.hasReconstructedLegacy && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Includes legacy tasks reconstructed from existing timestamps.
              </p>
            )}
          </div>
        </div>

        {pagedTasks.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="No task records in this period"
            description="Try expanding the date range or clearing filters."
          />
        ) : (
          <div className="space-y-2">
            {pagedTasks.map((task) => {
              const sKey = getTaskScheduledDateKey(task, timezone);
              const timing = getTaskCompletionTiming(task, timezone);
              return (
                <div
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 px-3 py-2 text-xs dark:border-white/10"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate font-medium ${
                        task.completed
                          ? "text-slate-400 line-through"
                          : "text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {sKey ? `Due ${sKey}` : "Unscheduled"}
                      {timing.completedKey ? ` · Completed ${timing.completedKey}` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                      task.completed
                        ? timing.status === "late"
                          ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                    }`}
                  >
                    {task.completed
                      ? timing.status === "late"
                        ? "Completed late"
                        : "Completed on time"
                      : "Incomplete"}
                  </span>
                </div>
              );
            })}

            {stats.periodTasks.length > historyLimit && (
              <button
                type="button"
                onClick={() => setHistoryLimit((n) => n + HISTORY_PAGE_SIZE)}
                className="mt-2 w-full rounded-xl border border-slate-200 py-2 text-xs font-medium text-indigo-600 hover:bg-slate-50 dark:border-white/10 dark:text-indigo-400 dark:hover:bg-white/5"
              >
                Load more ({stats.periodTasks.length - historyLimit} remaining)
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
