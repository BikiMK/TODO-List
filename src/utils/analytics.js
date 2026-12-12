import {
  DEFAULT_TIMEZONE,
  enumerateDateKeys,
  formatShortDateLabel,
  formatShortDayLabel,
  getMonthBounds,
  getMondayWeekdayIndex,
  shiftDateKey,
} from "./date.js";
import {
  getTaskCompletedDateInfo,
  getTaskCompletionTiming,
  getTaskOriginalScheduledKey,
  getTaskScheduledDateKey,
  wasTaskCompletedByDate,
} from "./history.js";

const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function filterTasksForAnalytics(tasks = [], filters = {}) {
  const { subjectId = "all", categoryId = "all", priority = "all" } = filters;
  return tasks.filter((task) => {
    if (task.deletedAt) return false;
    if (priority !== "all" && task.priority !== priority) return false;
    if (subjectId !== "all") {
      if (subjectId === "none" && task.subjectId) return false;
      if (subjectId !== "none" && task.subjectId !== subjectId) return false;
    }
    if (categoryId !== "all") {
      if (categoryId === "none" && task.categoryId) return false;
      if (categoryId !== "none" && task.categoryId !== categoryId) return false;
    }
    return true;
  });
}

/**
 * Reconcile authoritative task records with optional dailyStats summary docs
 * for each dateKey in `dayKeys`.
 */
export function buildDailySummaryMap({
  tasks = [],
  dayKeys = [],
  todayKey,
  timeZone = DEFAULT_TIMEZONE,
  dailyStatsDocs = [],
}) {
  const statsDocMap = new Map();
  for (const doc of dailyStatsDocs) {
    if (doc?.dateKey) statsDocMap.set(doc.dateKey, doc);
  }

  const scheduledByDay = new Map();
  const completedByDay = new Map();
  const rescheduledFromByDay = new Map();
  let hasReconstructedLegacy = false;

  for (const task of tasks) {
    if (task.deletedAt) continue;
    const scheduledKey = getTaskScheduledDateKey(task, timeZone);
    const originalKey = getTaskOriginalScheduledKey(task, timeZone);
    const { key: completedKey, isReconstructed } = getTaskCompletedDateInfo(
      task,
      timeZone
    );
    if (isReconstructed) hasReconstructedLegacy = true;

    if (scheduledKey) {
      if (!scheduledByDay.has(scheduledKey)) scheduledByDay.set(scheduledKey, []);
      scheduledByDay.get(scheduledKey).push(task);
    }
    if (originalKey && scheduledKey && originalKey !== scheduledKey) {
      rescheduledFromByDay.set(
        originalKey,
        (rescheduledFromByDay.get(originalKey) || 0) + 1
      );
    }
    if (task.completed && completedKey) {
      if (!completedByDay.has(completedKey)) completedByDay.set(completedKey, []);
      completedByDay.get(completedKey).push(task);
    }
  }

  const summaries = new Map();

  for (const dateKey of dayKeys) {
    const scheduled = scheduledByDay.get(dateKey) || [];
    const completedOnDate = completedByDay.get(dateKey) || [];
    const rescheduledFrom = rescheduledFromByDay.get(dateKey) || 0;
    const cachedDoc = statsDocMap.get(dateKey);

    if (
      scheduled.length === 0 &&
      completedOnDate.length === 0 &&
      rescheduledFrom === 0 &&
      cachedDoc &&
      tasks.length === 0
    ) {
      const planned = Number(cachedDoc.planned) || 0;
      const completedScheduled = Number(cachedDoc.completedScheduled) || 0;
      summaries.set(dateKey, {
        dateKey,
        planned,
        completedScheduled,
        completedDuringDay: Number(cachedDoc.completedDuringDay) || 0,
        completedOnTime: Number(cachedDoc.completedOnTime) || 0,
        completedLate: Number(cachedDoc.completedLate) || 0,
        incomplete: Math.max(0, planned - completedScheduled),
        overdue: Number(cachedDoc.overdue) || 0,
        rescheduledFrom: Number(cachedDoc.rescheduledFrom) || 0,
        archived: Number(cachedDoc.archived) || 0,
        completionRate:
          planned > 0 ? (completedScheduled / planned) * 100 : null,
        fromDerivedCache: true,
      });
      continue;
    }

    let completedScheduledEndOfDay = 0;
    let completedOnTime = 0;
    let completedLate = 0;
    let incomplete = 0;
    let overdue = 0;
    let archived = 0;

    for (const task of scheduled) {
      if (task.archivedAt) archived += 1;
      if (wasTaskCompletedByDate(task, dateKey, timeZone)) {
        completedScheduledEndOfDay += 1;
      }
      if (task.completed) {
        const timing = getTaskCompletionTiming(task, timeZone);
        if (timing.status === "late") {
          completedLate += 1;
        } else {
          completedOnTime += 1;
        }
      } else {
        incomplete += 1;
        if (dateKey < todayKey) overdue += 1;
      }
    }

    const planned = scheduled.length;
    const completionRate =
      planned > 0 ? (completedScheduledEndOfDay / planned) * 100 : null;

    summaries.set(dateKey, {
      dateKey,
      planned,
      completedScheduled: completedScheduledEndOfDay,
      completedDuringDay: completedOnDate.length,
      completedOnTime,
      completedLate,
      incomplete,
      overdue,
      rescheduledFrom,
      archived,
      completionRate,
      fromDerivedCache: false,
    });
  }

  return { summaries, hasReconstructedLegacy };
}

function aggregateWindowMetrics(tasks, dayKeys, todayKey, timeZone) {
  const { summaries, hasReconstructedLegacy } = buildDailySummaryMap({
    tasks,
    dayKeys,
    todayKey,
    timeZone,
  });

  const endKey = dayKeys[dayKeys.length - 1] || todayKey;
  const startKey = dayKeys[0] || todayKey;

  let plannedTotal = 0;
  let completedScheduledByEnd = 0;
  let completedDuringPeriod = 0;
  let completedOnTime = 0;
  let completedLate = 0;
  let incomplete = 0;
  let overdue = 0;
  let archived = 0;
  let rescheduled = 0;
  let productiveDays = 0;

  let bestDay = null;

  for (const key of dayKeys) {
    const day = summaries.get(key);
    if (!day) continue;
    plannedTotal += day.planned;
    completedDuringPeriod += day.completedDuringDay;
    completedOnTime += day.completedOnTime;
    completedLate += day.completedLate;
    incomplete += day.incomplete;
    overdue += day.overdue;
    archived += day.archived;
    rescheduled += day.rescheduledFrom;

    if (day.completedDuringDay > 0 || (day.planned > 0 && day.completedOnTime > 0)) {
      productiveDays += 1;
    }

    if (
      day.completedDuringDay > 0 &&
      (!bestDay ||
        day.completedDuringDay > bestDay.completed ||
        (day.completedDuringDay === bestDay.completed &&
          (day.completionRate ?? -1) > (bestDay.completionRate ?? -1)))
    ) {
      bestDay = {
        dateKey: key,
        completed: day.completedDuringDay,
        planned: day.planned,
        completionRate:
          day.completionRate !== null ? Math.round(day.completionRate) : null,
      };
    }
  }

  // Aggregate scheduled tasks completed by the end of the period
  for (const task of tasks) {
    if (task.deletedAt) continue;
    const scheduledKey = getTaskScheduledDateKey(task, timeZone);
    if (scheduledKey && scheduledKey >= startKey && scheduledKey <= endKey) {
      if (wasTaskCompletedByDate(task, endKey, timeZone)) {
        completedScheduledByEnd += 1;
      }
    }
  }

  const completionRate =
    plannedTotal > 0 ? (completedScheduledByEnd / plannedTotal) * 100 : null;

  return {
    plannedTotal,
    completedScheduledByEnd,
    completedDuringPeriod,
    completedOnTime,
    completedLate,
    incomplete,
    overdue,
    archived,
    rescheduled,
    productiveDays,
    bestDay,
    completionRate,
    summaries,
    hasReconstructedLegacy,
  };
}

function computeStreaks(dayKeys, summaries, todayKey) {
  let currentStreak = 0;
  let longestStreak = 0;
  let running = 0;

  for (const key of dayKeys) {
    if (key > todayKey) break;
    const day = summaries.get(key);
    const isProductive =
      Boolean(day) &&
      (day.completedDuringDay > 0 ||
        (day.planned > 0 && day.completedScheduled > 0));
    if (isProductive) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else if (day && day.planned > 0) {
      running = 0;
    } else {
      // Days with no tasks break streak only if zero completed and zero planned?
      // Require active completions on consecutive days for strict productive streak,
      // except today if day isn't over yet.
      if (key !== todayKey) {
        running = 0;
      }
    }
  }

  // Walk backwards from todayKey (or endKey) for current streak
  const activeKeys = dayKeys.filter((k) => k <= todayKey);
  for (let i = activeKeys.length - 1; i >= 0; i -= 1) {
    const key = activeKeys[i];
    const day = summaries.get(key);
    const isProductive =
      Boolean(day) &&
      (day.completedDuringDay > 0 ||
        (day.planned > 0 && day.completedScheduled > 0));
    if (isProductive) {
      currentStreak += 1;
    } else if (i === activeKeys.length - 1 && key === todayKey) {
      // Today hasn't finished yet; don't break yesterday's active streak
      continue;
    } else {
      break;
    }
  }

  return { currentStreak, longestStreak };
}

export function computeAdvancedPeriodStatistics({
  tasks = [],
  subjects = [],
  categories = [],
  startKey,
  endKey,
  prevStartKey,
  prevEndKey,
  todayKey,
  periodType = "weekly",
  timeZone = DEFAULT_TIMEZONE,
  filters = {},
}) {
  const filteredTasks = filterTasksForAnalytics(tasks, filters);
  const allCurrentKeys = enumerateDateKeys(startKey, endKey, 400);
  const allPrevKeys =
    prevStartKey && prevEndKey
      ? enumerateDateKeys(prevStartKey, prevEndKey, 400)
      : [];

  // Detect partial current period (contains todayKey and ends after todayKey)
  const isPartialPeriod =
    startKey <= todayKey && todayKey < endKey && periodType !== "daily";

  const currentComparableKeys = isPartialPeriod
    ? enumerateDateKeys(startKey, todayKey, 400)
    : allCurrentKeys;

  const prevComparableKeys =
    isPartialPeriod && allPrevKeys.length > 0
      ? allPrevKeys.slice(0, currentComparableKeys.length)
      : allPrevKeys;

  const currentMetrics = aggregateWindowMetrics(
    filteredTasks,
    allCurrentKeys,
    todayKey,
    timeZone
  );

  const comparableCurrentMetrics = isPartialPeriod
    ? aggregateWindowMetrics(
        filteredTasks,
        currentComparableKeys,
        todayKey,
        timeZone
      )
    : currentMetrics;

  const prevMetrics =
    prevComparableKeys.length > 0
      ? aggregateWindowMetrics(
          filteredTasks,
          prevComparableKeys,
          todayKey,
          timeZone
        )
      : null;

  const hasPrevData =
    Boolean(prevMetrics) &&
    (prevMetrics.plannedTotal > 0 || prevMetrics.completedDuringPeriod > 0);

  const currentRate = comparableCurrentMetrics.completionRate;
  const prevRate = prevMetrics ? prevMetrics.completionRate : null;

  const completionRateGrowthPp =
    hasPrevData && currentRate !== null && prevRate !== null
      ? Number((currentRate - prevRate).toFixed(1))
      : null;

  const completedCountGrowthPct =
    hasPrevData && prevMetrics.completedDuringPeriod > 0
      ? Number(
          (
            ((comparableCurrentMetrics.completedDuringPeriod -
              prevMetrics.completedDuringPeriod) /
              prevMetrics.completedDuringPeriod) *
            100
          ).toFixed(1)
        )
      : null;

  const elapsedDays = Math.max(
    1,
    allCurrentKeys.filter((k) => k <= todayKey).length || allCurrentKeys.length
  );
  const averageDailyCompleted = Number(
    (currentMetrics.completedDuringPeriod / elapsedDays).toFixed(1)
  );

  const streaks = computeStreaks(
    allCurrentKeys,
    currentMetrics.summaries,
    todayKey
  );

  // Daily trend for line chart & heatmap
  const dailyTrend = allCurrentKeys.map((key) => {
    const d = currentMetrics.summaries.get(key);
    return {
      dateKey: key,
      label:
        allCurrentKeys.length <= 7
          ? formatShortDayLabel(key)
          : formatShortDateLabel(key),
      fullDate: formatShortDateLabel(key),
      planned: d?.planned || 0,
      completed: d?.completedDuringDay || 0,
      completedScheduled: d?.completedScheduled || 0,
      completedOnTime: d?.completedOnTime || 0,
      completedLate: d?.completedLate || 0,
      overdue: d?.overdue || 0,
      completionRate:
        d && d.completionRate !== null ? Math.round(d.completionRate) : null,
    };
  });

  // Weekday breakdown (Mon-Sun)
  const weekdayBuckets = WEEKDAY_NAMES.map((name) => ({
    name: name.slice(0, 3),
    fullName: name,
    completed: 0,
    planned: 0,
  }));
  for (const key of allCurrentKeys) {
    const idx = getMondayWeekdayIndex(key);
    const d = currentMetrics.summaries.get(key);
    if (d) {
      weekdayBuckets[idx].completed += d.completedDuringDay;
      weekdayBuckets[idx].planned += d.planned;
    }
  }
  const mostProductiveWeekday = weekdayBuckets.reduce(
    (best, cur) => (cur.completed > (best?.completed || 0) ? cur : best),
    null
  );

  // Weekly breakdown inside Monthly/Custom view
  const weeklyTrend = [];
  for (let i = 0; i < dailyTrend.length; i += 7) {
    const slice = dailyTrend.slice(i, i + 7);
    const planned = slice.reduce((acc, s) => acc + s.planned, 0);
    const completed = slice.reduce((acc, s) => acc + s.completed, 0);
    const compSched = slice.reduce((acc, s) => acc + s.completedScheduled, 0);
    weeklyTrend.push({
      label: `${slice[0]?.fullDate || ""} – ${slice[slice.length - 1]?.fullDate || ""}`,
      shortLabel: `W${Math.floor(i / 7) + 1}`,
      planned,
      completed,
      completionRate: planned > 0 ? Math.round((compSched / planned) * 100) : null,
    });
  }

  // Monthly breakdown (for Yearly view)
  const monthlyTrend = [];
  const yearNum = Number(startKey.slice(0, 4));
  for (let m = 0; m < 12; m += 1) {
    const mb = getMonthBounds(yearNum, m);
    const mKeys = enumerateDateKeys(mb.startKey, mb.endKey, 31).filter(
      (k) => k >= startKey && k <= endKey
    );
    if (mKeys.length === 0) continue;
    let planned = 0;
    let completed = 0;
    let compSched = 0;
    for (const k of mKeys) {
      const d = currentMetrics.summaries.get(k);
      if (d) {
        planned += d.planned;
        completed += d.completedDuringDay;
        compSched += d.completedScheduled;
      }
    }
    monthlyTrend.push({
      monthIndex: m,
      label: MONTH_NAMES[m],
      planned,
      completed,
      completionRate: planned > 0 ? Math.round((compSched / planned) * 100) : null,
    });
  }

  const bestMonth = monthlyTrend.reduce(
    (best, cur) => (cur.completed > (best?.completed || 0) ? cur : best),
    null
  );

  // Tasks scoped to current period for Subject / Category / Priority breakdown
  const periodTasks = filteredTasks.filter((task) => {
    const sKey = getTaskScheduledDateKey(task, timeZone);
    const cInfo = getTaskCompletedDateInfo(task, timeZone);
    return (
      (sKey && sKey >= startKey && sKey <= endKey) ||
      (cInfo.key && cInfo.key >= startKey && cInfo.key <= endKey)
    );
  });

  const subjectStatsMap = new Map();
  for (const s of subjects) {
    subjectStatsMap.set(s.id, {
      id: s.id,
      name: s.name,
      color: s.color || "#6366f1",
      total: 0,
      completed: 0,
    });
  }
  const categoryStatsMap = new Map();
  for (const c of categories) {
    categoryStatsMap.set(c.id, {
      id: c.id,
      name: c.name,
      color: c.color || "#8b5cf6",
      total: 0,
      completed: 0,
    });
  }
  const priorityStats = {
    high: { key: "high", label: "High", total: 0, completed: 0, color: "#f43f5e" },
    medium: {
      key: "medium",
      label: "Medium",
      total: 0,
      completed: 0,
      color: "#f59e0b",
    },
    low: { key: "low", label: "Low", total: 0, completed: 0, color: "#10b981" },
  };

  for (const task of periodTasks) {
    if (task.subjectId && subjectStatsMap.has(task.subjectId)) {
      const entry = subjectStatsMap.get(task.subjectId);
      entry.total += 1;
      if (task.completed) entry.completed += 1;
    }
    if (task.categoryId && categoryStatsMap.has(task.categoryId)) {
      const entry = categoryStatsMap.get(task.categoryId);
      entry.total += 1;
      if (task.completed) entry.completed += 1;
    }
    const p = priorityStats[task.priority] || priorityStats.medium;
    p.total += 1;
    if (task.completed) p.completed += 1;
  }

  const subjectProgress = Array.from(subjectStatsMap.values())
    .filter((s) => s.total > 0)
    .map((s) => ({
      ...s,
      percentage: Math.round((s.completed / s.total) * 100),
    }));

  const categoryProgress = Array.from(categoryStatsMap.values())
    .filter((c) => c.total > 0)
    .map((c) => ({
      ...c,
      percentage: Math.round((c.completed / c.total) * 100),
    }));

  const priorityBreakdown = Object.values(priorityStats).map((p) => ({
    ...p,
    percentage: p.total > 0 ? Math.round((p.completed / p.total) * 100) : 0,
  }));

  const distribution = [
    {
      name: "On time",
      value: currentMetrics.completedOnTime,
      color: "#10b981",
    },
    {
      name: "Late",
      value: currentMetrics.completedLate,
      color: "#f59e0b",
    },
    {
      name: "Incomplete",
      value: currentMetrics.incomplete,
      color: "#64748b",
    },
  ];

  return {
    startKey,
    endKey,
    isPartialPeriod,
    hasPrevData,
    plannedTotal: currentMetrics.plannedTotal,
    completedScheduledByEnd: currentMetrics.completedScheduledByEnd,
    completedDuringPeriod: currentMetrics.completedDuringPeriod,
    completedOnTime: currentMetrics.completedOnTime,
    completedLate: currentMetrics.completedLate,
    incomplete: currentMetrics.incomplete,
    overdue: currentMetrics.overdue,
    archived: currentMetrics.archived,
    rescheduled: currentMetrics.rescheduled,
    completionRate:
      currentMetrics.completionRate !== null
        ? Number(currentMetrics.completionRate.toFixed(1))
        : null,
    prevCompletionRate:
      hasPrevData && prevRate !== null ? Number(prevRate.toFixed(1)) : null,
    prevCompletedDuringPeriod: hasPrevData
      ? prevMetrics.completedDuringPeriod
      : null,
    completionRateGrowthPp,
    completedCountGrowthPct,
    productiveDays: currentMetrics.productiveDays,
    averageDailyCompleted,
    bestDay: currentMetrics.bestDay,
    mostProductiveWeekday:
      mostProductiveWeekday && mostProductiveWeekday.completed > 0
        ? mostProductiveWeekday
        : null,
    bestMonth: bestMonth && bestMonth.completed > 0 ? bestMonth : null,
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    dailyTrend,
    weekdayBuckets,
    weeklyTrend,
    monthlyTrend,
    subjectProgress,
    categoryProgress,
    priorityBreakdown,
    distribution,
    periodTasks,
    hasReconstructedLegacy: currentMetrics.hasReconstructedLegacy,
  };
}
