"use client";

import { useMemo } from "react";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@/context/ThemeContext";
import { DEFAULT_TIMEZONE, classifyTaskSchedule } from "@/utils/date";
import { computeDashboardStats, sortTasks } from "@/utils/stats";
import TaskCard from "@/components/tasks/TaskCard";
import EmptyState from "@/components/ui/EmptyState";

export default function DashboardView({
  tasks = [],
  categories = [],
  subjects = [],
  studyGoals = [],
  timezone = DEFAULT_TIMEZONE,
  recentlyAddedTaskId = null,
  exitingTaskId = null,
  onToggleComplete,
  onToggleSubtask,
  onEditTask,
  onDeleteTask,
  onOpenNewTask,
  onNavigateSection,
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const stats = useMemo(
    () =>
      computeDashboardStats({
        tasks,
        subjects,
        studyGoals,
        timeZone: timezone,
      }),
    [tasks, subjects, studyGoals, timezone]
  );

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

  const todaysTasks = useMemo(() => {
    const list = tasks.filter(
      (t) => classifyTaskSchedule(t, timezone).isToday
    );
    return sortTasks(list, "priority", timezone).slice(0, 6);
  }, [tasks, timezone]);

  const gridStroke = isDark ? "rgba(255,255,255,0.08)" : "#e2e8f0";
  const axisColor = isDark ? "#94a3b8" : "#64748b";
  const tooltipStyle = {
    backgroundColor: isDark ? "#1c2029" : "#ffffff",
    borderColor: isDark ? "rgba(255,255,255,0.12)" : "#e2e8f0",
    borderRadius: "12px",
    fontSize: "12px",
    color: isDark ? "#f1f5f9" : "#0f172a",
  };

  const kpiCards = [
    {
      label: "Total Tasks",
      value: stats.totalTasks,
      sub: `${stats.completionRate}% completion rate`,
      icon: Layers,
      accent: "text-indigo-600 bg-indigo-500/10 dark:text-indigo-400",
      onClick: () => onNavigateSection("all"),
    },
    {
      label: "Completed",
      value: stats.completedTasks,
      sub: "Finished across all lists",
      icon: CheckCircle2,
      accent: "text-emerald-600 bg-emerald-500/10 dark:text-emerald-400",
      onClick: () => onNavigateSection("completed"),
    },
    {
      label: "Pending",
      value: stats.pendingTasks,
      sub: `${stats.upcomingTasks} upcoming`,
      icon: Clock,
      accent: "text-blue-600 bg-blue-500/10 dark:text-blue-400",
      onClick: () => onNavigateSection("all"),
    },
    {
      label: "Overdue",
      value: stats.overdueTasks,
      sub: stats.overdueTasks > 0 ? "Needs attention" : "All caught up",
      icon: AlertCircle,
      accent:
        stats.overdueTasks > 0
          ? "text-rose-600 bg-rose-500/10 dark:text-rose-400"
          : "text-slate-500 bg-slate-500/10 dark:text-slate-400",
      onClick: () => onNavigateSection("overdue"),
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left transition hover:border-slate-300 dark:border-white/10 dark:bg-[#161920] dark:hover:border-white/20"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${card.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {card.value}
                </span>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {card.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Progress Row: Today, Daily Study Goal, Overall Completion Rate */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Today&apos;s Progress</span>
            <Calendar className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.todayProgress}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {stats.todayCompleted}/{stats.todayTotal} due today
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div
              className="android-progress-bar h-full rounded-full bg-indigo-600 transition-all"
              style={{ width: `${stats.todayProgress}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Daily Study Goals</span>
            <Target className="h-4 w-4 text-violet-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.dailyGoalPercentage}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {stats.dailyGoalCompleted}/{stats.dailyGoalTotal} goals met
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div
              className="android-progress-bar h-full rounded-full bg-violet-600 transition-all"
              style={{ width: `${stats.dailyGoalPercentage}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Overall Completion Rate</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {stats.completionRate}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {stats.studyTasksCompleted}/{stats.studyTasksTotal} study tasks
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div
              className="android-progress-bar h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${stats.completionRate}%` }}
            />
          </div>
        </div>
      </div>

      {/* Charts: Daily & Weekly Task Completion */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daily Task Completion (7 Days)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Completed vs. planned tasks in your timezone ({timezone})
              </p>
            </div>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.dailyChartData} barGap={4}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={gridStroke}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={26}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar
                  dataKey="planned"
                  name="Due / Planned"
                  fill={isDark ? "#334155" : "#cbd5e1"}
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="completed"
                  name="Completed"
                  fill="#6366f1"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Weekly Task Completion (4 Weeks)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tasks created vs. completed per 7-day window
              </p>
            </div>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.weeklyChartData} barGap={4}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={gridStroke}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={26}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar
                  dataKey="created"
                  name="Created"
                  fill={isDark ? "#334155" : "#cbd5e1"}
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="completed"
                  name="Completed"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Subject-wise progress + Today's Tasks */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Subject-wise Progress
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection("study")}
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Open Study Planner
            </button>
          </div>

          {stats.subjectProgress.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No subjects tracked yet"
              description="Add subjects in the Study Planner to monitor subject-wise completion."
              actionLabel="Go to Study Planner"
              onAction={() => onNavigateSection("study")}
            />
          ) : (
            <div className="space-y-3.5">
              {stats.subjectProgress.map((sub) => (
                <div key={sub.id}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: sub.color }}
                      />
                      <span>{sub.name}</span>
                    </span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      {sub.completed}/{sub.total} ({sub.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                    <div
                      className="android-progress-bar h-full rounded-full transition-all"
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

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Focus
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Quick check-off for tasks due today
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenNewTask}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection("today")}
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                View all
              </button>
            </div>
          </div>

          {todaysTasks.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="Nothing scheduled for today"
              description="Add a task with today's deadline to plan your day."
              actionLabel="Add Today's Task"
              onAction={onOpenNewTask}
            />
          ) : (
            <div className="space-y-2.5">
              {todaysTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  category={
                    task.categoryId ? categoryMap.get(task.categoryId) : null
                  }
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
