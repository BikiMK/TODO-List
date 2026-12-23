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
export function useOverdueTasks(
  userId,
  todayKey,
  enabled = false,
  refreshSignal = 0
) {
  const baseScope =
    enabled && userId && todayKey && db ? `${userId}:${todayKey}` : null;
  const scopeKey = baseScope ? `${baseScope}:${refreshSignal}` : null;

  const [state, setState] = useState({
    baseScope: null,
    items: [],
  });

  useEffect(() => {
    if (!baseScope || !scopeKey || !userId || !todayKey || !db) {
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
        setState({ baseScope, items: docs });
      },
      () => {
        // Non-blocking fallback: primary useTasks listener remains active
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [baseScope, scopeKey, userId, todayKey]);

  const overdueTasks = useMemo(() => {
    if (!baseScope || state.baseScope !== baseScope) return [];
    return state.items.filter(
      (t) => !t.deletedAt && !t.archivedAt && !t.completed
    );
  }, [baseScope, state]);

  return { overdueTasks };
}
