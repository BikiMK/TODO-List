export const APP_NAME = "FocusFlow";

export const PRIORITY_CONFIG = {
  high: {
    label: "High",
    badgeClass:
      "bg-rose-500/12 text-rose-600 border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    dotClass: "bg-rose-500",
  },
  medium: {
    label: "Medium",
    badgeClass:
      "bg-amber-500/12 text-amber-700 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    dotClass: "bg-amber-500",
  },
  low: {
    label: "Low",
    badgeClass:
      "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
    dotClass: "bg-emerald-500",
  },
};

export const COLOR_SWATCHES = [
  "#6366f1", // Indigo
  "#3b82f6", // Blue
  "#8b5cf6", // Violet
  "#06b6d4", // Cyan
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#f43f5e", // Rose
  "#64748b", // Slate
];

export const NAV_SECTIONS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "today", label: "Today" },
  { id: "calendar", label: "Calendar" },
  { id: "statistics", label: "Statistics" },
  { id: "upcoming", label: "Upcoming" },
  { id: "all", label: "All Tasks" },
  { id: "overdue", label: "Overdue" },
  { id: "completed", label: "Completed" },
  { id: "study", label: "Study Goals" },
  { id: "studyTracker", label: "Study Tracker", androidOnly: true },
  { id: "categories", label: "Categories" },
];
