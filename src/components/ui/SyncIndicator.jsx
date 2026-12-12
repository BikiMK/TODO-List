"use client";

import { AlertCircle, Cloud, CloudOff, RefreshCw } from "lucide-react";

const STATE_CONFIG = {
  offline: {
    label: "Offline",
    defaultTitle:
      "You are offline. Changes are saved locally and will sync automatically when reconnected.",
    badgeStyle:
      "bg-amber-500/10 text-amber-700 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    Icon: CloudOff,
    spin: false,
  },
  error: {
    label: "Connection failed",
    defaultTitle:
      "Unable to reach Cloud Firestore. Check your network or browser extensions.",
    badgeStyle:
      "bg-rose-500/10 text-rose-700 border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    Icon: AlertCircle,
    spin: false,
  },
  syncing: {
    label: "Syncing",
    defaultTitle: "Synchronizing pending local changes to Cloud Firestore...",
    badgeStyle:
      "bg-indigo-500/10 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
    Icon: RefreshCw,
    spin: true,
  },
  connecting: {
    label: "Connecting",
    defaultTitle: "Connecting to Cloud Firestore...",
    badgeStyle:
      "bg-slate-500/10 text-slate-700 border-slate-500/20 dark:bg-white/10 dark:text-slate-300 dark:border-white/15",
    Icon: RefreshCw,
    spin: true,
  },
  cached: {
    label: "Cached",
    defaultTitle:
      "Showing local persistent cache while verifying server updates.",
    badgeStyle:
      "bg-slate-500/10 text-slate-700 border-slate-500/20 dark:bg-white/10 dark:text-slate-300 dark:border-white/15",
    Icon: Cloud,
    spin: false,
  },
  synced: {
    label: "Synced",
    defaultTitle: "All changes are synced with Cloud Firestore.",
    badgeStyle:
      "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25",
    Icon: Cloud,
    spin: false,
  },
};

export default function SyncIndicator({
  syncState,
  syncDetail = "",
  isOnline = true,
  hasPendingWrites = false,
  fromCache = false,
  compact = false,
}) {
  let resolvedState = syncState;
  if (!resolvedState) {
    if (!isOnline) {
      resolvedState = "offline";
    } else if (hasPendingWrites) {
      resolvedState = "syncing";
    } else if (fromCache) {
      resolvedState = "cached";
    } else {
      resolvedState = "connecting";
    }
  }

  const config = STATE_CONFIG[resolvedState] || STATE_CONFIG.connecting;
  const { label, defaultTitle, badgeStyle, Icon, spin } = config;

  return (
    <span
      title={syncDetail || defaultTitle}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${badgeStyle}`}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${spin ? "animate-spin" : ""}`} />
      {!compact && <span>{label}</span>}
    </span>
  );
}
