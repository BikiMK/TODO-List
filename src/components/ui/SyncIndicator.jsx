"use client";

import { Cloud, CloudOff, RefreshCw } from "lucide-react";

export default function SyncIndicator({
  isOnline,
  hasPendingWrites,
  fromCache,
  compact = false,
}) {
  let label = "Synced";
  let title = "All changes are synced with Cloud Firestore.";
  let badgeStyle =
    "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25";
  let Icon = Cloud;
  let spin = false;

  if (!isOnline) {
    label = "Offline";
    title =
      "You are offline. Changes are saved locally and will sync automatically when reconnected.";
    badgeStyle =
      "bg-amber-500/10 text-amber-700 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30";
    Icon = CloudOff;
  } else if (hasPendingWrites) {
    label = "Syncing";
    title = "Synchronizing pending local changes to Cloud Firestore...";
    badgeStyle =
      "bg-indigo-500/10 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30";
    Icon = RefreshCw;
    spin = true;
  } else if (fromCache) {
    label = "Cached";
    title = "Showing local persistent cache while verifying server updates.";
    badgeStyle =
      "bg-slate-500/10 text-slate-700 border-slate-500/20 dark:bg-white/10 dark:text-slate-300 dark:border-white/15";
    Icon = Cloud;
  }

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${badgeStyle}`}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${spin ? "animate-spin" : ""}`} />
      {!compact && <span>{label}</span>}
    </span>
  );
}
