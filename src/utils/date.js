export const DEFAULT_TIMEZONE =
  process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE || "Asia/Kolkata";

export const COMMON_TIMEZONES = [
  { value: "Asia/Kolkata", label: "India Standard Time (Asia/Kolkata)" },
  { value: "UTC", label: "UTC (Coordinated Universal Time)" },
  { value: "America/New_York", label: "Eastern Time (America/New_York)" },
  { value: "America/Los_Angeles", label: "Pacific Time (America/Los_Angeles)" },
  { value: "Europe/London", label: "London (Europe/London)" },
  { value: "Europe/Berlin", label: "Berlin (Europe/Berlin)" },
  { value: "Asia/Singapore", label: "Singapore (Asia/Singapore)" },
  { value: "Asia/Tokyo", label: "Tokyo (Asia/Tokyo)" },
  { value: "Australia/Sydney", label: "Sydney (Australia/Sydney)" },
];

/**
 * Safely convert Firestore Timestamp, Date, ISO string, or epoch number into a Date.
 */
export function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value?.toDate === "function") {
    const d = value.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === "object" && typeof value.seconds === "number") {
    return new Date(value.seconds * 1000);
  }
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * Format a Date (or timestamp) to YYYY-MM-DD in the given IANA timezone.
 */
export function getDateKeyInTimezone(input = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const date = toDate(input);
  if (!date) return null;
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }
}

/**
 * Extract YYYY-MM-DD key from a task's dueDate field (stored either as YYYY-MM-DD string or timestamp).
 */
export function getTaskDueDateKey(dueDate, timeZone = DEFAULT_TIMEZONE) {
  if (!dueDate) return null;
  if (typeof dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim())) {
    return dueDate.trim();
  }
  return getDateKeyInTimezone(dueDate, timeZone);
}

/**
 * Shift a YYYY-MM-DD date key by `deltaDays` (UTC calendar arithmetic on YYYY-MM-DD).
 */
export function shiftDateKey(dateKey, deltaDays) {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return utcDate.toISOString().slice(0, 10);
}

/**
 * Return an array of the last `days` YYYY-MM-DD keys ending with today in `timeZone`.
 */
export function getRecentDateKeys(days = 7, timeZone = DEFAULT_TIMEZONE) {
  const todayKey = getDateKeyInTimezone(new Date(), timeZone);
  const keys = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    keys.push(shiftDateKey(todayKey, -i));
  }
  return keys;
}

/**
 * Format a YYYY-MM-DD key into a friendly label like "Today", "Tomorrow", "Yesterday", or "Dec 14".
 */
export function formatDueDateLabel(dueDate, timeZone = DEFAULT_TIMEZONE) {
  const key = getTaskDueDateKey(dueDate, timeZone);
  if (!key) return "No due date";

  const todayKey = getDateKeyInTimezone(new Date(), timeZone);
  const tomorrowKey = shiftDateKey(todayKey, 1);
  const yesterdayKey = shiftDateKey(todayKey, -1);

  if (key === todayKey) return "Today";
  if (key === tomorrowKey) return "Tomorrow";
  if (key === yesterdayKey) return "Yesterday";

  const [y, m, d] = key.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const currentYear = Number(todayKey.slice(0, 4));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(y !== currentYear ? { year: "numeric" } : {}),
  }).format(utc);
}

/**
 * Format short weekday/day label for charts from a YYYY-MM-DD key.
 */
export function formatShortDayLabel(dateKey) {
  if (!dateKey) return "";
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
  }).format(utc);
}

export function formatShortDateLabel(dateKey) {
  if (!dateKey) return "";
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  }).format(utc);
}

/**
 * Determine whether a task is due today, upcoming, or overdue relative to `timeZone`.
 */
export function classifyTaskSchedule(task, timeZone = DEFAULT_TIMEZONE) {
  const todayKey = getDateKeyInTimezone(new Date(), timeZone);
  const dueKey = getTaskDueDateKey(task?.dueDate, timeZone);

  if (!dueKey) {
    return { dueKey: null, isToday: false, isUpcoming: false, isOverdue: false };
  }

  const isOverdue = !task.completed && dueKey < todayKey;
  const isToday = dueKey === todayKey;
  const isUpcoming = !task.completed && dueKey > todayKey;

  return { dueKey, isToday, isUpcoming, isOverdue };
}

export function formatRelativeTimestamp(value, timeZone = DEFAULT_TIMEZONE) {
  const date = toDate(value);
  if (!date) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
