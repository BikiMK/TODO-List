"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchDailyStatsForRange,
  fetchTasksForDateRange,
  upsertDailyStats,
} from "@/services/firestoreService";
import { DEFAULT_TIMEZONE, getDateKeyInTimezone } from "@/utils/date";
import { buildDailySummaryMap } from "@/utils/analytics";
import { formatFirestoreError } from "./useFirestoreCollection";

const MAX_CACHE_ENTRIES = 24;

/**
 * Fetches period-scoped historical tasks and optional dailyStats caches
 * from Cloud Firestore with in-memory caching, deduplication, and
 * real-time merging with live workspace tasks.
 */
export function useTaskHistory({
  userId,
  startKey,
  endKey,
  timeZone = DEFAULT_TIMEZONE,
  liveTasks = [],
  includeDailyStats = false,
}) {
  const cacheRef = useRef(new Map());
  const reconciledRef = useRef(new Set());
  const mountedRef = useRef(true);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const requestKey =
    userId && startKey && endKey
      ? `${userId}:${timeZone}:${startKey}:${endKey}:${includeDailyStats ? 1 : 0}`
      : null;

  const [fetchState, setFetchState] = useState({
    requestKey: null,
    tasks: [],
    dailyStats: [],
    error: null,
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!requestKey || !userId || !startKey || !endKey) return;

    let active = true;
    const cached = cacheRef.current.get(requestKey);
    if (cached && refreshNonce === 0) {
      queueMicrotask(() => {
        if (!active || !mountedRef.current) return;
        setFetchState({
          requestKey,
          tasks: cached.tasks,
          dailyStats: cached.dailyStats,
          error: null,
        });
      });
      return () => {
        active = false;
      };
    }

    Promise.all([
      fetchTasksForDateRange(userId, startKey, endKey, timeZone),
      includeDailyStats
        ? fetchDailyStatsForRange(userId, startKey, endKey)
        : Promise.resolve([]),
    ])
      .then(([tasks, dailyStats]) => {
        if (!active || !mountedRef.current) return;

        if (cacheRef.current.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = cacheRef.current.keys().next().value;
          cacheRef.current.delete(oldestKey);
        }
        cacheRef.current.set(requestKey, { tasks, dailyStats });

        setFetchState({
          requestKey,
          tasks,
          dailyStats,
          error: null,
        });
      })
      .catch((err) => {
        if (!active || !mountedRef.current) return;
        setFetchState({
          requestKey,
          tasks: cached?.tasks || [],
          dailyStats: cached?.dailyStats || [],
          error: formatFirestoreError(err, "task history"),
        });
      });

    return () => {
      active = false;
    };
  }, [
    requestKey,
    userId,
    startKey,
    endKey,
    timeZone,
    includeDailyStats,
    refreshNonce,
  ]);

  const refresh = useCallback(() => {
    if (requestKey) {
      cacheRef.current.delete(requestKey);
    }
    setRefreshNonce((n) => n + 1);
  }, [requestKey]);

  const hasLoaded =
    Boolean(requestKey) && fetchState.requestKey === requestKey;

  const fetchedTasks = useMemo(
    () => (hasLoaded ? fetchState.tasks : []),
    [hasLoaded, fetchState.tasks]
  );
  const dailyStats = useMemo(
    () => (hasLoaded ? fetchState.dailyStats : []),
    [hasLoaded, fetchState.dailyStats]
  );

  // Merge fetched historical range tasks with live workspace tasks so local/cross-device
  // updates reflect immediately without extra Firestore reads.
  const mergedTasks = useMemo(() => {
    const byId = new Map();
    for (const t of fetchedTasks) {
      byId.set(t.id, t);
    }
    for (const t of liveTasks) {
      byId.set(t.id, t);
    }
    return Array.from(byId.values());
  }, [fetchedTasks, liveTasks]);

  const reconcileDailyStatsDoc = useCallback(
    (dateKey) => {
      if (!userId || !dateKey || !hasLoaded) return;
      const dedupeKey = `${userId}:${dateKey}`;
      if (reconciledRef.current.has(dedupeKey)) return;

      const todayKey = getDateKeyInTimezone(new Date(), timeZone);
      const { summaries } = buildDailySummaryMap({
        tasks: mergedTasks,
        dayKeys: [dateKey],
        todayKey,
        timeZone,
      });
      const summary = summaries.get(dateKey);
      if (!summary) return;

      const existing = dailyStats.find((d) => d.dateKey === dateKey);
      const changed =
        !existing ||
        existing.planned !== summary.planned ||
        existing.completedScheduled !== summary.completedScheduled ||
        existing.completedDuringDay !== summary.completedDuringDay ||
        existing.completedOnTime !== summary.completedOnTime ||
        existing.completedLate !== summary.completedLate;

      reconciledRef.current.add(dedupeKey);
      if (changed && (summary.planned > 0 || summary.completedDuringDay > 0)) {
        upsertDailyStats(userId, dateKey, summary).catch(() => {
          // Non-blocking derived cache write
        });
      }
    },
    [userId, hasLoaded, mergedTasks, dailyStats, timeZone]
  );

  return {
    tasks: mergedTasks,
    dailyStats,
    loading: Boolean(requestKey) && !hasLoaded,
    error: hasLoaded ? fetchState.error : null,
    refresh,
    reconcileDailyStatsDoc,
  };
}
