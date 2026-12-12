import {
  DEFAULT_TIMEZONE,
  getDateKeyInTimezone,
  getTaskDueDateKey,
} from "./date.js";

/**
 * Extract the effective scheduled YYYY-MM-DD key for a task, supporting
 * both new `scheduledDateKey` and legacy `dueDate` fields.
 */
export function getTaskScheduledDateKey(task, timeZone = DEFAULT_TIMEZONE) {
  if (!task) return null;
  if (
    typeof task.scheduledDateKey === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(task.scheduledDateKey)
  ) {
    return task.scheduledDateKey;
  }
  return getTaskDueDateKey(task.dueDate, timeZone);
}

/**
 * Extract original scheduled YYYY-MM-DD key before rescheduling, falling back
 * to current scheduled key if never rescheduled or legacy.
 */
export function getTaskOriginalScheduledKey(task, timeZone = DEFAULT_TIMEZONE) {
  if (!task) return null;
  if (
    typeof task.originalScheduledDateKey === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(task.originalScheduledDateKey)
  ) {
    return task.originalScheduledDateKey;
  }
  return getTaskScheduledDateKey(task, timeZone);
}

/**
 * Extract the YYYY-MM-DD completion key without fabricating timestamps.
 * Returns { key, isReconstructed } where key is null if no completion time exists.
 */
export function getTaskCompletedDateInfo(task, timeZone = DEFAULT_TIMEZONE) {
  if (!task?.completed) {
    return { key: null, isReconstructed: false };
  }
  if (
    typeof task.completedDateKey === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(task.completedDateKey)
  ) {
    return { key: task.completedDateKey, isReconstructed: false };
  }
  if (task.completedAt) {
    const key = getDateKeyInTimezone(task.completedAt, timeZone);
    return { key, isReconstructed: Boolean(key) };
  }
  return { key: null, isReconstructed: false };
}

/**
 * Determine whether a task was completed on time (on or before scheduled date),
 * late (after scheduled date), or unknown if unscheduled / missing timestamp.
 */
export function getTaskCompletionTiming(task, timeZone = DEFAULT_TIMEZONE) {
  if (!task?.completed) {
    return { status: "incomplete", completedKey: null, isReconstructed: false };
  }
  if (typeof task.completedOnTime === "boolean" && task.completedDateKey) {
    return {
      status: task.completedOnTime ? "on_time" : "late",
      completedKey: task.completedDateKey,
      isReconstructed: false,
    };
  }
  const { key: completedKey, isReconstructed } = getTaskCompletedDateInfo(
    task,
    timeZone
  );
  const scheduledKey = getTaskScheduledDateKey(task, timeZone);
  if (!completedKey) {
    return {
      status: "completed_unknown_date",
      completedKey: null,
      isReconstructed: false,
    };
  }
  if (!scheduledKey) {
    return { status: "on_time", completedKey, isReconstructed };
  }
  return {
    status: completedKey <= scheduledKey ? "on_time" : "late",
    completedKey,
    isReconstructed,
  };
}

/**
 * Check if a task was completed on or before `endOfDayKey` using recorded
 * completionHistory when available, or completedAt/completedDateKey otherwise.
 * Prevents a task completed days later from counting as completed on an earlier day.
 */
export function wasTaskCompletedByDate(task, endOfDayKey, timeZone = DEFAULT_TIMEZONE) {
  if (!task) return false;

  if (Array.isArray(task.completionHistory) && task.completionHistory.length > 0) {
    let lastStateBeforeOrOnDay = null;
    for (const evt of task.completionHistory) {
      if (evt?.dateKey && evt.dateKey <= endOfDayKey) {
        lastStateBeforeOrOnDay = evt.action;
      }
    }
    if (lastStateBeforeOrOnDay !== null) {
      return lastStateBeforeOrOnDay === "completed";
    }
  }

  if (!task.completed) return false;
  const { key: completedKey } = getTaskCompletedDateInfo(task, timeZone);
  if (!completedKey) return false;
  return completedKey <= endOfDayKey;
}

/**
 * Determine detailed status of a task for a specific calendar date `dateKey`.
 * Supports differentiating:
 * - completed_on_time
 * - completed_late
 * - incomplete
 * - overdue
 * - rescheduled
 * - archived
 */
export function classifyTaskForCalendarDate(
  task,
  dateKey,
  todayKey,
  timeZone = DEFAULT_TIMEZONE
) {
  const scheduledKey = getTaskScheduledDateKey(task, timeZone);
  const originalKey = getTaskOriginalScheduledKey(task, timeZone);
  const { status: timingStatus, completedKey, isReconstructed } =
    getTaskCompletionTiming(task, timeZone);

  const isArchived = Boolean(task?.archivedAt);
  const isSoftDeleted = Boolean(task?.deletedAt);
  const hasRescheduleHistory =
    Array.isArray(task?.rescheduleHistory) && task.rescheduleHistory.length > 0;
  const isRescheduled =
    hasRescheduleHistory ||
    Boolean(originalKey && scheduledKey && originalKey !== scheduledKey);
  const wasRescheduledFromThisDate =
    originalKey === dateKey && scheduledKey !== dateKey;

  let badge = "incomplete";
  if (task.completed) {
    if (timingStatus === "late") {
      badge = "completed_late";
    } else {
      badge = "completed_on_time";
    }
  } else if (scheduledKey && scheduledKey < todayKey) {
    badge = "overdue";
  }

  const completedAtEndOfDate = wasTaskCompletedByDate(task, dateKey, timeZone);
  const completedOnThisDate = completedKey === dateKey;

  return {
    scheduledKey,
    originalKey,
    completedKey,
    isReconstructed,
    isArchived,
    isSoftDeleted,
    isRescheduled,
    wasRescheduledFromThisDate,
    completedAtEndOfDate,
    completedOnThisDate,
    badge,
  };
}
