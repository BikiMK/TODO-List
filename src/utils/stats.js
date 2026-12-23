import {
  DEFAULT_TIMEZONE,
  classifyTaskSchedule,
  formatShortDateLabel,
  formatShortDayLabel,
  getDateKeyInTimezone,
  getRecentDateKeys,
  getTaskDueDateKey,
  shiftDateKey,
} from "./date.js";
import { getTaskOriginalScheduledKey } from "./history.js";

const PRIORITY_WEIGHT = {
  high: 3,
  medium: 2,
  low: 1,
};

export function getSubtaskProgress(subtasks = []) {
  if (!Array.isArray(subtasks) || subtasks.length === 0) {
    return { total: 0, completed: 0, percentage: 0 };
  }
  const completed = subtasks.filter((item) => Boolean(item?.completed)).length;
  const total = subtasks.length;
  return {
    total,
    completed,
    percentage: Math.round((completed / total) * 100),
  };
}

/**
 * Compute all real-time dashboard & study planner metrics directly from Firestore state.
 */
export function computeDashboardStats({
  tasks = [],
  subjects = [],
  studyGoals = [],
  timeZone = DEFAULT_TIMEZONE,
}) {
  const todayKey = getDateKeyInTimezone(new Date(), timeZone);

  let totalTasks = tasks.length;
  let completedTasks = 0;
  let pendingTasks = 0;
  let overdueTasks = 0;
  let todayTotal = 0;
  let todayCompleted = 0;
  let upcomingTasks = 0;
  let studyTasksTotal = 0;
  let studyTasksCompleted = 0;

  const subjectMap = new Map();
  for (const subject of subjects) {
    subjectMap.set(subject.id, {
      id: subject.id,
      name: subject.name,
      color: subject.color || "#6366f1",
      total: 0,
      completed: 0,
      pending: 0,
      percentage: 0,
    });
  }

  const dailyCompletionCounts = new Map();
  const recent7Keys = getRecentDateKeys(7, timeZone);
  for (const key of recent7Keys) {
    dailyCompletionCounts.set(key, 0);
  }

  for (const task of tasks) {
    const { dueKey, isToday, isUpcoming, isOverdue } = classifyTaskSchedule(task, timeZone);

    if (task.completed) {
      completedTasks += 1;
    } else {
      pendingTasks += 1;
    }

    if (isOverdue) overdueTasks += 1;
    if (isUpcoming) upcomingTasks += 1;

    if (isToday) {
      todayTotal += 1;
      if (task.completed) todayCompleted += 1;
    }

    if (task.subjectId) {
      studyTasksTotal += 1;
      if (task.completed) studyTasksCompleted += 1;
      const entry = subjectMap.get(task.subjectId);
      if (entry) {
        entry.total += 1;
        if (task.completed) {
          entry.completed += 1;
        } else {
          entry.pending += 1;
        }
      }
    }

    if (task.completed && task.completedAt) {
      const completedKey = getDateKeyInTimezone(task.completedAt, timeZone);
      if (completedKey && dailyCompletionCounts.has(completedKey)) {
        dailyCompletionCounts.set(
          completedKey,
          dailyCompletionCounts.get(completedKey) + 1
        );
      }
    } else if (task.completed && dueKey && dailyCompletionCounts.has(dueKey)) {
      // Fallback if completedAt is temporarily null during optimistic local write
      dailyCompletionCounts.set(dueKey, dailyCompletionCounts.get(dueKey) + 1);
    }
  }

  const subjectProgress = Array.from(subjectMap.values()).map((s) => ({
    ...s,
    percentage: s.total > 0 ? Math.round((s.completed / s.total) * 100) : 0,
  }));

  const completionRate =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const todayProgress =
    todayTotal > 0 ? Math.round((todayCompleted / todayTotal) * 100) : 0;

  // Daily study goals for today
  const todaysGoals = studyGoals.filter((g) => g.dateKey === todayKey);
  const dailyGoalMetrics = computeStudyGoalsProgress(todaysGoals, tasks, timeZone);

  // Daily task completion chart (last 7 days)
  const dailyChartData = recent7Keys.map((dateKey) => {
    const completedOnDay = dailyCompletionCounts.get(dateKey) || 0;
    const dueOnDay = tasks.filter(
      (t) => getTaskDueDateKey(t.dueDate, timeZone) === dateKey
    ).length;
    return {
      dateKey,
      label: formatShortDayLabel(dateKey),
      fullDate: formatShortDateLabel(dateKey),
      completed: completedOnDay,
      planned: dueOnDay,
    };
  });

  // Weekly task completion chart (last 4 weeks ending with current week)
  const weeklyChartData = computeWeeklyChartData(tasks, todayKey, timeZone);

  return {
    todayKey,
    totalTasks,
    completedTasks,
    pendingTasks,
    overdueTasks,
    todayTotal,
    todayCompleted,
    todayProgress,
    upcomingTasks,
    completionRate,
    studyTasksTotal,
    studyTasksCompleted,
    studyTasksRemaining: Math.max(0, studyTasksTotal - studyTasksCompleted),
    dailyGoalCompleted: dailyGoalMetrics.completedGoals,
    dailyGoalTotal: dailyGoalMetrics.totalGoals,
    dailyGoalPercentage: dailyGoalMetrics.overallPercentage,
    dailyGoalDetails: dailyGoalMetrics.goals,
    subjectProgress,
    dailyChartData,
    weeklyChartData,
  };
}

export function computeStudyGoalsProgress(goals = [], tasks = [], timeZone = DEFAULT_TIMEZONE) {
  if (!goals.length) {
    return {
      totalGoals: 0,
      completedGoals: 0,
      overallPercentage: 0,
      goals: [],
    };
  }

  let totalTarget = 0;
  let totalAchieved = 0;
  let completedGoals = 0;

  const detailed = goals.map((goal) => {
    const target = Math.max(1, Number(goal.targetCount) || 1);
    let achieved = 0;

    if (goal.subjectId) {
      // Count completed tasks for that subject on goal.dateKey (or completed today matching subject)
      achieved = tasks.filter((t) => {
        if (!t.completed || t.subjectId !== goal.subjectId) return false;
        const completedKey = t.completedAt
          ? getDateKeyInTimezone(t.completedAt, timeZone)
          : getTaskDueDateKey(t.dueDate, timeZone);
        return completedKey === goal.dateKey;
      }).length;
    } else {
      // General daily study goal: count completed tasks on goal.dateKey (preferring study tasks, or manual increment + completed tasks)
      const completedOnDate = tasks.filter((t) => {
        if (!t.completed) return false;
        const completedKey = t.completedAt
          ? getDateKeyInTimezone(t.completedAt, timeZone)
          : getTaskDueDateKey(t.dueDate, timeZone);
        return completedKey === goal.dateKey;
      }).length;
      achieved = Math.max(Number(goal.manualProgress) || 0, completedOnDate);
    }

    if (typeof goal.manualProgress === "number" && goal.manualProgress > achieved) {
      achieved = goal.manualProgress;
    }

    const capped = Math.min(target, achieved);
    const percentage = Math.round((capped / target) * 100);
    const isMet = achieved >= target;
    if (isMet) completedGoals += 1;

    totalTarget += target;
    totalAchieved += capped;

    return {
      ...goal,
      targetCount: target,
      achievedCount: achieved,
      percentage,
      isMet,
    };
  });

  return {
    totalGoals: goals.length,
    completedGoals,
    overallPercentage: totalTarget > 0 ? Math.round((totalAchieved / totalTarget) * 100) : 0,
    goals: detailed,
  };
}

function computeWeeklyChartData(tasks, todayKey, timeZone) {
  const weeks = [];
  for (let w = 3; w >= 0; w -= 1) {
    const endKey = shiftDateKey(todayKey, -w * 7);
    const startKey = shiftDateKey(endKey, -6);

    let completed = 0;
    let created = 0;

    for (const task of tasks) {
      if (task.completed) {
        const cKey = task.completedAt
          ? getDateKeyInTimezone(task.completedAt, timeZone)
          : getTaskDueDateKey(task.dueDate, timeZone);
        if (cKey && cKey >= startKey && cKey <= endKey) {
          completed += 1;
        }
      }
      const createdKey = getDateKeyInTimezone(task.createdAt, timeZone);
      if (createdKey && createdKey >= startKey && createdKey <= endKey) {
        created += 1;
      }
    }

    weeks.push({
      label: w === 0 ? "This Wk" : `${formatShortDateLabel(startKey)}`,
      range: `${formatShortDateLabel(startKey)} – ${formatShortDateLabel(endKey)}`,
      completed,
      created,
    });
  }
  return weeks;
}

export function sortTasks(tasks, sortBy = "dueDate", timeZone = DEFAULT_TIMEZONE) {
  const copy = [...tasks];
  copy.sort((a, b) => {
    // Always keep incomplete tasks above completed tasks in mixed views unless sorting strictly
    if (sortBy !== "completedAt" && a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }

    if (sortBy === "priority") {
      const diff =
        (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      if (diff !== 0) return diff;
    }

    if (sortBy === "dueDate") {
      const aDue = getTaskDueDateKey(a.dueDate, timeZone) || "9999-12-31";
      const bDue = getTaskDueDateKey(b.dueDate, timeZone) || "9999-12-31";
      if (aDue !== bDue) return aDue.localeCompare(bDue);
    }

    // Fallback or explicit createdAt descending
    const aTime = getSortableMillis(a.createdAt);
    const bTime = getSortableMillis(b.createdAt);
    return bTime - aTime;
  });
  return copy;
}

function getSortableMillis(val) {
  if (!val) return 0;
  if (typeof val?.toMillis === "function") return val.toMillis();
  if (typeof val === "object" && typeof val.seconds === "number") {
    return val.seconds * 1000;
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

/**
 * Sort overdue incomplete tasks by priority (high -> medium -> low),
 * then by original due date ascending (oldest overdue task first).
 */
export function sortOverdueTasks(tasks = [], timeZone = DEFAULT_TIMEZONE) {
  const copy = [...tasks];
  copy.sort((a, b) => {
    const pDiff =
      (PRIORITY_WEIGHT[b?.priority] || 0) -
      (PRIORITY_WEIGHT[a?.priority] || 0);
    if (pDiff !== 0) return pDiff;

    const aOrig =
      getTaskOriginalScheduledKey(a, timeZone) ||
      getTaskDueDateKey(a?.dueDate, timeZone) ||
      "9999-12-31";
    const bOrig =
      getTaskOriginalScheduledKey(b, timeZone) ||
      getTaskDueDateKey(b?.dueDate, timeZone) ||
      "9999-12-31";
    if (aOrig !== bOrig) return aOrig.localeCompare(bOrig);

    return getSortableMillis(b?.createdAt) - getSortableMillis(a?.createdAt);
  });
  return copy;
}

/**
 * Partition tasks into overdue incomplete tasks and today's tasks,
 * keeping today's completion percentage separate from overdue counts.
 */
export function partitionTodayAndOverdueTasks(
  tasks = [],
  timeZone = DEFAULT_TIMEZONE,
  referenceTodayKey = null
) {
  const todayKey =
    referenceTodayKey || getDateKeyInTimezone(new Date(), timeZone);
  const overdueTasks = [];
  const todayTasks = [];
  let todayTotal = 0;
  let todayCompleted = 0;
  let todayPending = 0;

  for (const task of tasks) {
    if (!task || task.deletedAt || task.archivedAt) continue;
    const { isToday, isOverdue } = classifyTaskSchedule(
      task,
      timeZone,
      todayKey
    );
    if (isOverdue) {
      overdueTasks.push(task);
    } else if (isToday) {
      todayTasks.push(task);
      todayTotal += 1;
      if (task.completed) {
        todayCompleted += 1;
      } else {
        todayPending += 1;
      }
    }
  }

  const todayProgress =
    todayTotal > 0 ? Math.round((todayCompleted / todayTotal) * 100) : 0;

  return {
    todayKey,
    overdueTasks,
    todayTasks,
    todayTotal,
    todayCompleted,
    todayPending,
    todayProgress,
    pendingWithOverdue: todayPending + overdueTasks.length,
  };
}
