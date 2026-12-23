"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Real-time indexed listener specifically for incomplete overdue tasks
 * (`completed == false` AND `dueDate < todayKey`), reusing the existing
 * composite index `[completed ASC, dueDate ASC]`.
 *
 * Scoped to `enabled === true` (Android mobile) so older uncompleted tasks
 * beyond the 150-task startup cap are never dropped and completed historical
 * documents are never unnecessarily fetched.
 */
export function useOverdueTasks(userId, todayKey, enabled = false) {
  const scopeKey =
    enabled && userId && todayKey && db ? `${userId}:${todayKey}` : null;

  const [state, setState] = useState({
    scopeKey: null,
    items: [],
  });

  useEffect(() => {
    if (!scopeKey || !userId || !todayKey || !db) {
      return;
    }

    let active = true;
    const colRef = collection(db, "users", userId, "tasks");
    const q = query(
      colRef,
      where("completed", "==", false),
      where("dueDate", "<", todayKey),
      orderBy("dueDate", "asc")
    );

    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (!active) return;
        const docs = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          _hasPendingWrites: d.metadata.hasPendingWrites,
        }));
        setState({ scopeKey, items: docs });
      },
      () => {
        // Non-blocking fallback: primary useTasks listener remains active
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [scopeKey, userId, todayKey]);

  const overdueTasks = useMemo(() => {
    if (!scopeKey || state.scopeKey !== scopeKey) return [];
    return state.items.filter(
      (t) => !t.deletedAt && !t.archivedAt && !t.completed
    );
  }, [scopeKey, state]);

  return { overdueTasks };
}
