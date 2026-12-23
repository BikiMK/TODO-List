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
 * Compute integer calendar days between a past dueDate (YYYY-MM-DD) and todayKey.
 * Returns 0 if not overdue or invalid; otherwise >= 1.
 */
export function getOverdueDaysCount(
  dueDate,
  timeZone = DEFAULT_TIMEZONE,
  referenceTodayKey = null
) {
  const dueKey = getTaskDueDateKey(dueDate, timeZone);
  const todayKey =
    referenceTodayKey || getDateKeyInTimezone(new Date(), timeZone);
  if (!dueKey || !todayKey || dueKey >= todayKey) return 0;

  const [dy, dm, dd] = dueKey.split("-").map(Number);
  const [ty, tm, td] = todayKey.split("-").map(Number);
  const dueUtc = Date.UTC(dy, dm - 1, dd);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  return Math.max(0, Math.round((todayUtc - dueUtc) / 86400000));
}

/**
 * Determine whether a task is due today, upcoming, or overdue relative to `timeZone`.
 */
export function classifyTaskSchedule(
  task,
  timeZone = DEFAULT_TIMEZONE,
  referenceTodayKey = null
) {
  const todayKey =
    referenceTodayKey || getDateKeyInTimezone(new Date(), timeZone);
  const dueKey = getTaskDueDateKey(task?.dueDate, timeZone);

  if (!dueKey) {
    return {
      dueKey: null,
      isToday: false,
      isUpcoming: false,
      isOverdue: false,
      overdueDays: 0,
    };
  }

  const isOverdue = !task.completed && dueKey < todayKey;
  const isToday = dueKey === todayKey;
  const isUpcoming = !task.completed && dueKey > todayKey;
  const overdueDays = isOverdue
    ? getOverdueDaysCount(dueKey, timeZone, todayKey)
    : 0;

  return { dueKey, isToday, isUpcoming, isOverdue, overdueDays };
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

/**
 * Return number of days in a given month (monthIndex is 0-11), handling leap years.
 */
export function getDaysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Return YYYY-MM-DD bounds for a given year and 0-based monthIndex.
 */
export function getMonthBounds(year, monthIndex) {
  const daysInMonth = getDaysInMonth(year, monthIndex);
  const mm = String(monthIndex + 1).padStart(2, "0");
  const ddEnd = String(daysInMonth).padStart(2, "0");
  return {
    year,
    monthIndex,
    daysInMonth,
    startKey: `${year}-${mm}-01`,
    endKey: `${year}-${mm}-${ddEnd}`,
  };
}

/**
 * Return 0 (Monday) .. 6 (Sunday) weekday index for a YYYY-MM-DD key.
 */
export function getMondayWeekdayIndex(dateKey) {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return 0;
  const [y, m, d] = dateKey.split("-").map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  return (utcDay + 6) % 7; // 0=Mon..6=Sun
}

/**
 * Return Monday-to-Sunday bounds and all 7 dayKeys for the week containing `dateKey`.
 */
export function getWeekBounds(dateKey) {
  const monOffset = getMondayWeekdayIndex(dateKey);
  const startKey = shiftDateKey(dateKey, -monOffset);
  const dayKeys = [];
  for (let i = 0; i < 7; i += 1) {
    dayKeys.push(shiftDateKey(startKey, i));
  }
  return {
    startKey,
    endKey: dayKeys[6],
    dayKeys,
  };
}

/**
 * Return YYYY-MM-DD bounds for a full calendar year.
 */
export function getYearBounds(year) {
  return {
    year,
    startKey: `${year}-01-01`,
    endKey: `${year}-12-31`,
  };
}

/**
 * Enumerate inclusive YYYY-MM-DD keys between startKey and endKey (capped safely).
 */
export function enumerateDateKeys(startKey, endKey, maxDays = 400) {
  if (!startKey || !endKey || startKey > endKey) return [];
  const keys = [];
  let cursor = startKey;
  while (cursor && cursor <= endKey && keys.length < maxDays) {
    keys.push(cursor);
    cursor = shiftDateKey(cursor, 1);
  }
  return keys;
}

/**
 * Format a YYYY-MM-DD key as a readable header like "Saturday, Dec 12, 2026".
 */
export function formatFullDateLabel(dateKey) {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return "";
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(utc);
}

/**
 * Convert a local wall-clock time in `timeZone` on `dateKey` to a UTC Date instant.
 */
function zonedWallTimeToUtc(dateKey, hour, minute, second, ms, timeZone) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const approxUtc = new Date(Date.UTC(y, m - 1, d, hour, minute, second, ms));
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(approxUtc);

    const map = {};
    for (const part of parts) {
      if (part.type !== "literal") map[part.type] = Number(part.value);
    }
    const tzHour = map.hour === 24 ? 0 : map.hour;
    const tzAsUtcMs = Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      tzHour,
      map.minute,
      map.second,
      ms
    );
    const offsetMs = tzAsUtcMs - approxUtc.getTime();
    return new Date(approxUtc.getTime() - offsetMs);
  } catch {
    return approxUtc;
  }
}

/**
 * Return exact UTC Date boundaries [start, end] for a YYYY-MM-DD range in `timeZone`.
 */
export function getTimezoneRangeUtcBounds(
  startKey,
  endKey,
  timeZone = DEFAULT_TIMEZONE
) {
  return {
    start: zonedWallTimeToUtc(startKey, 0, 0, 0, 0, timeZone),
    end: zonedWallTimeToUtc(endKey, 23, 59, 59, 999, timeZone),
  };
}
