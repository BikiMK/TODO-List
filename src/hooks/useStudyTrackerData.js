"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { TRACKER_COLLECTIONS } from "@/utils/tracker";

const DEFAULT_PAGE_LIMIT = 150;

function useTrackerSnapshot(baseKey, refreshTrigger, queryFactory) {
  const attemptKey = baseKey ? `${baseKey}:${refreshTrigger}` : null;
  const [state, setState] = useState({
    baseKey: null,
    items: [],
    hasSnapshot: false,
    fromCache: false,
    hasPendingWrites: false,
    error: null,
  });

  useEffect(() => {
    if (!baseKey || !attemptKey || !db) return;
    let active = true;
    const q = queryFactory(db);
    if (!q) return;

    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (!active) return;
        setState({
          baseKey,
          items: snapshot.docs.map((d) => ({ id: d.id, ...d.data() })),
          hasSnapshot: true,
          fromCache: snapshot.metadata.fromCache,
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
          error: null,
        });
      },
      (err) => {
        if (!active) return;
        setState((prev) => ({
          baseKey,
          items: prev.baseKey === baseKey ? prev.items : [],
          hasSnapshot: true,
          fromCache: prev.baseKey === baseKey ? prev.fromCache : false,
          hasPendingWrites: false,
          error: err?.message || "Unable to sync Study Tracker data.",
        }));
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
    // queryFactory intentionally keyed by baseKey and attemptKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey, attemptKey]);

  const items = useMemo(
    () => (baseKey && state.baseKey === baseKey ? state.items : []),
    [baseKey, state]
  );

  return {
    items,
    loading: Boolean(baseKey) && (!state.hasSnapshot || state.baseKey !== baseKey),
    fromCache: baseKey && state.baseKey === baseKey ? state.fromCache : false,
    hasPendingWrites:
      baseKey && state.baseKey === baseKey ? state.hasPendingWrites : false,
    error: baseKey && state.baseKey === baseKey ? state.error : null,
  };
}

export function useTrackerSubjects(userId, enabled, refreshTrigger = 0) {
  const baseKey = enabled && userId ? `subjects:${userId}` : null;
  return useTrackerSnapshot(baseKey, refreshTrigger, (firestore) =>
    query(
      collection(firestore, "users", userId, TRACKER_COLLECTIONS.subjects),
      where("archived", "==", false),
      orderBy("order", "asc"),
      limit(DEFAULT_PAGE_LIMIT)
    )
  );
}

export function useTrackerTopicsForSubject(
  userId,
  subjectId,
  enabled,
  refreshTrigger = 0,
  pageLimit = DEFAULT_PAGE_LIMIT
) {
  const baseKey =
    enabled && userId && subjectId ? `topics:${userId}:${subjectId}:${pageLimit}` : null;
  return useTrackerSnapshot(baseKey, refreshTrigger, (firestore) =>
    query(
      collection(firestore, "users", userId, TRACKER_COLLECTIONS.topics),
      where("subjectId", "==", subjectId),
      where("archived", "==", false),
      orderBy("order", "asc"),
      limit(pageLimit)
    )
  );
}

export function useTrackerBooks(userId, enabled, refreshTrigger = 0) {
  const baseKey = enabled && userId ? `books:${userId}` : null;
  return useTrackerSnapshot(baseKey, refreshTrigger, (firestore) =>
    query(
      collection(firestore, "users", userId, TRACKER_COLLECTIONS.books),
      where("archived", "==", false),
      orderBy("order", "asc"),
      limit(DEFAULT_PAGE_LIMIT)
    )
  );
}

export function useTrackerChaptersForBook(
  userId,
  bookId,
  enabled,
  refreshTrigger = 0,
  pageLimit = DEFAULT_PAGE_LIMIT
) {
  const baseKey =
    enabled && userId && bookId ? `chapters:${userId}:${bookId}:${pageLimit}` : null;
  return useTrackerSnapshot(baseKey, refreshTrigger, (firestore) =>
    query(
      collection(firestore, "users", userId, TRACKER_COLLECTIONS.chapters),
      where("bookId", "==", bookId),
      where("archived", "==", false),
      orderBy("order", "asc"),
      limit(pageLimit)
    )
  );
}
