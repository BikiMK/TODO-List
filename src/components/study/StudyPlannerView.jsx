"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Minus,
  Pencil,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { COLOR_SWATCHES } from "@/lib/constants";
import EmptyState from "@/components/ui/EmptyState";
import TaskCard from "@/components/tasks/TaskCard";
import { DEFAULT_TIMEZONE, getDateKeyInTimezone } from "@/utils/date";
import { computeStudyGoalsProgress, sortTasks } from "@/utils/stats";

export default function StudyPlannerView({
  tasks = [],
  subjects = [],
  categories = [],
  studyGoals = [],
  selectedSubjectFilter = "all",
  onSelectSubjectFilter,
  timezone = DEFAULT_TIMEZONE,
  recentlyAddedTaskId = null,
  exitingTaskId = null,
  onAddSubject,
  onEditSubject,
  onDeleteSubject,
  onAddStudyGoal,
  onEditStudyGoal,
  onDeleteStudyGoal,
  onToggleComplete,
  onToggleSubtask,
  onEditTask,
  onDeleteTask,
  onOpenNewStudyTask,
}) {
  // Subject form state
  const [subjectName, setSubjectName] = useState("");
  const [subjectColor, setSubjectColor] = useState(COLOR_SWATCHES[1]);
  const [editingSubjectId, setEditingSubjectId] = useState(null);
  const [subjectError, setSubjectError] = useState("");
  const [savingSubject, setSavingSubject] = useState(false);

  // Study Goal form state
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState(3);
  const [goalSubjectId, setGoalSubjectId] = useState("");
  const [goalError, setGoalError] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);

  // Study task status tab
  const [taskTab, setTaskTab] = useState("remaining");

  const todayKey = getDateKeyInTimezone(new Date(), timezone);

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

  const subjectStats = useMemo(() => {
    const map = new Map();
    subjects.forEach((s) =>
      map.set(s.id, { total: 0, completed: 0, remaining: 0 })
    );
    tasks.forEach((t) => {
      if (t.subjectId && map.has(t.subjectId)) {
        const entry = map.get(t.subjectId);
        entry.total += 1;
        if (t.completed) {
          entry.completed += 1;
        } else {
          entry.remaining += 1;
        }
      }
    });
    return map;
  }, [subjects, tasks]);

  const todaysGoals = useMemo(
    () => studyGoals.filter((g) => g.dateKey === todayKey),
    [studyGoals, todayKey]
  );

  const goalProgress = useMemo(
    () => computeStudyGoalsProgress(todaysGoals, tasks, timezone),
    [todaysGoals, tasks, timezone]
  );

  const filteredStudyTasks = useMemo(() => {
    const list = tasks.filter((t) => {
      if (!t.subjectId) return false;
      if (selectedSubjectFilter !== "all" && t.subjectId !== selectedSubjectFilter) {
        return false;
      }
      if (taskTab === "remaining" && t.completed) return false;
      if (taskTab === "completed" && !t.completed) return false;
      return true;
    });
    return sortTasks(list, "dueDate", timezone);
  }, [tasks, selectedSubjectFilter, taskTab, timezone]);

  const totalStudyTasks = useMemo(
    () => tasks.filter((t) => Boolean(t.subjectId)).length,
    [tasks]
  );
  const completedStudyTasks = useMemo(
    () => tasks.filter((t) => Boolean(t.subjectId) && t.completed).length,
    [tasks]
  );

  const handleSaveSubject = async (e) => {
    e.preventDefault();
    if (!subjectName.trim()) {
      setSubjectError("Subject name is required.");
      return;
    }
    setSubjectError("");
    setSavingSubject(true);
    try {
      if (editingSubjectId) {
        await onEditSubject(editingSubjectId, {
          name: subjectName.trim(),
          color: subjectColor,
        });
        setEditingSubjectId(null);
      } else {
        await onAddSubject({ name: subjectName.trim(), color: subjectColor });
      }
      setSubjectName("");
      setSubjectColor(COLOR_SWATCHES[1]);
    } catch (err) {
      setSubjectError(err?.message || "Failed to save subject.");
    } finally {
      setSavingSubject(false);
    }
  };

  const handleSaveGoal = async (e) => {
    e.preventDefault();
    if (!goalTitle.trim()) {
      setGoalError("Goal title is required.");
      return;
    }
    setGoalError("");
    setSavingGoal(true);
    try {
      await onAddStudyGoal({
        title: goalTitle.trim(),
        targetCount: Number(goalTarget) || 1,
        subjectId: goalSubjectId || null,
        dateKey: todayKey,
      });
      setGoalTitle("");
      setGoalTarget(3);
      setGoalSubjectId("");
    } catch (err) {
      setGoalError(err?.message || "Failed to create study goal.");
    } finally {
      setSavingGoal(false);
    }
  };

  const adjustManualGoal = async (goal, delta) => {
    const current = Number(goal.manualProgress) || 0;
    const next = Math.max(0, Math.min(100, current + delta));
    await onEditStudyGoal(goal.id, { manualProgress: next });
  };

  return (
    <div className="space-y-6">
      {/* Top header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Study Planner &amp; Daily Goals
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Set daily study targets, organize subjects, and track completed vs. remaining study tasks.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenNewStudyTask(
              selectedSubjectFilter !== "all" ? selectedSubjectFilter : subjects[0]?.id || null
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Study Task</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Daily Goal Progress</span>
            <Target className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {goalProgress.overallPercentage}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {goalProgress.completedGoals}/{goalProgress.totalGoals} goals met today
            </span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div
              className="android-progress-bar h-full rounded-full bg-indigo-600 transition-all"
              style={{ width: `${goalProgress.overallPercentage}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Completed Study Tasks</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {completedStudyTasks}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              of {totalStudyTasks} study tasks
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Remaining Study Tasks</span>
            <GraduationCap className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {Math.max(0, totalStudyTasks - completedStudyTasks)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              across {subjects.length} subjects
            </span>
          </div>
        </div>
      </div>

      {/* Daily Study Goals Section */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Today&apos;s Study Goals ({todayKey})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically tracks completed tasks today, or step progress manually with + / -.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveGoal} className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            value={goalTitle}
            onChange={(e) => setGoalTitle(e.target.value)}
            placeholder="e.g., Complete 3 Data Structures practice sets"
            maxLength={200}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-white/10 dark:bg-[#101319] dark:text-slate-100 sm:col-span-6"
          />
          <select
            aria-label="Study goal subject"
            value={goalSubjectId}
            onChange={(e) => setGoalSubjectId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#101319] dark:text-slate-100 sm:col-span-3"
          >
            <option value="">All study tasks</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2 sm:col-span-3">
            <input
              type="number"
              min={1}
              max={100}
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              aria-label="Target task count"
              className="w-20 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#101319] dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={savingGoal}
              className="flex-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {savingGoal ? "Adding..." : "Add Goal"}
            </button>
          </div>
        </form>
        {goalError && (
          <p className="mb-3 text-xs font-medium text-rose-600 dark:text-rose-400">
            {goalError}
          </p>
        )}

        {goalProgress.goals.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
            No study goals set for today yet. Add a daily target above to keep momentum.
          </p>
        ) : (
          <div className="space-y-2.5">
            {goalProgress.goals.map((goal) => {
              const linkedSubject = goal.subjectId
                ? subjectMap.get(goal.subjectId)
                : null;
              return (
                <div
                  key={goal.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 dark:border-white/10 dark:bg-white/[0.02]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          goal.isMet ? "bg-emerald-500" : "bg-indigo-500"
                        }`}
                      />
                      <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {goal.title}
                      </span>
                      {linkedSubject && (
                        <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 dark:border-white/10 dark:bg-[#161920] dark:text-slate-300">
                          {linkedSubject.name}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                        {goal.achievedCount}/{goal.targetCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustManualGoal(goal, -1)}
                        aria-label="Decrease goal progress"
                        className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-white dark:border-white/10 dark:hover:bg-white/10"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustManualGoal(goal, 1)}
                        aria-label="Increase goal progress"
                        className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-white dark:border-white/10 dark:hover:bg-white/10"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteStudyGoal(goal)}
                        aria-label={`Delete goal ${goal.title}`}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all ${
                        goal.isMet ? "bg-emerald-500" : "bg-indigo-600"
                      }`}
                      style={{ width: `${goal.percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Subjects Management */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920] sm:p-5">
        <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
          Subjects
        </h3>

        <form onSubmit={handleSaveSubject} className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={subjectName}
            onChange={(e) => setSubjectName(e.target.value)}
            placeholder={
              editingSubjectId
                ? "Update subject name..."
                : "Add a subject (e.g., Mathematics, System Design, Physics)"
            }
            maxLength={80}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-white/10 dark:bg-[#101319] dark:text-slate-100"
          />
          <div className="flex items-center gap-1.5">
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setSubjectColor(swatch)}
                aria-label={`Select subject color ${swatch}`}
                className={`h-6 w-6 rounded-full transition ${
                  subjectColor === swatch
                    ? "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-[#161920]"
                    : "opacity-80 hover:opacity-100"
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {editingSubjectId && (
              <button
                type="button"
                onClick={() => {
                  setEditingSubjectId(null);
                  setSubjectName("");
                }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={savingSubject}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{editingSubjectId ? "Update Subject" : "Add Subject"}</span>
            </button>
          </div>
        </form>
        {subjectError && (
          <p className="mb-3 text-xs font-medium text-rose-600 dark:text-rose-400">
            {subjectError}
          </p>
        )}

        {subjects.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No subjects yet"
            description="Create your study subjects above to track subject-wise completion."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {subjects.map((sub) => {
              const st = subjectStats.get(sub.id) || {
                total: 0,
                completed: 0,
                remaining: 0,
              };
              const pct =
                st.total > 0 ? Math.round((st.completed / st.total) * 100) : 0;
              const selected = selectedSubjectFilter === sub.id;

              return (
                <div
                  key={sub.id}
                  onClick={() =>
                    onSelectSubjectFilter(selected ? "all" : sub.id)
                  }
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    selected
                      ? "border-indigo-500 bg-indigo-50/40 dark:border-indigo-400/60 dark:bg-indigo-500/10"
                      : "border-slate-200/80 bg-slate-50/40 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/20"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: sub.color || "#3b82f6" }}
                      />
                      <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {sub.name}
                      </span>
                    </div>
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubjectId(sub.id);
                          setSubjectName(sub.name);
                          setSubjectColor(sub.color || COLOR_SWATCHES[1]);
                        }}
                        aria-label={`Edit subject ${sub.name}`}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSubject(sub)}
                        aria-label={`Delete subject ${sub.name}`}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {st.completed} done · {st.remaining} left
                    </span>
                    <span className="font-semibold tabular-nums">{pct}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="android-progress-bar h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: sub.color || "#3b82f6",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Study Tasks List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {selectedSubjectFilter === "all"
                ? "Study Tasks"
                : `${subjectMap.get(selectedSubjectFilter)?.name || "Subject"} Tasks`}
            </h3>
            {selectedSubjectFilter !== "all" && (
              <button
                type="button"
                onClick={() => onSelectSubjectFilter("all")}
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                All subjects
              </button>
            )}
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#161920]">
            {[
              { id: "remaining", label: "Remaining" },
              { id: "completed", label: "Completed" },
              { id: "all", label: "All" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTaskTab(tab.id)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                  taskTab === tab.id
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredStudyTasks.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="No study tasks in this view"
            description="Create a task and assign a subject to track it in your Study Planner."
            actionLabel="Add Study Task"
            onAction={() =>
              onOpenNewStudyTask(
                selectedSubjectFilter !== "all"
                  ? selectedSubjectFilter
                  : subjects[0]?.id || null
              )
            }
          />
        ) : (
          <div className="space-y-2.5">
            {filteredStudyTasks.map((task) => (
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
          </div>
        )}
      </section>
    </div>
  );
}
