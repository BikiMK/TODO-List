"use client";

import { useCallback, useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";

const INITIAL_LOAD_TIMEOUT_MS = 5000;

export function formatFirestoreError(err, contextLabel = "data") {
  const code = err?.code || "";
  switch (code) {
    case "permission-denied":
      return `Permission denied while accessing ${contextLabel}. Check that firestore.rules are deployed and you are signed in with the owning Google account.`;
    case "failed-precondition":
      return `Firestore query for ${contextLabel} requires an index or database setup (${err?.message || "failed-precondition"}).`;
    case "unavailable":
      return `Cloud Firestore is unreachable while loading ${contextLabel}. Check your network or verify firestore.googleapis.com is not blocked.`;
    case "unauthenticated":
      return "Your authentication session is no longer valid. Please sign out and sign back in.";
    default:
      return err?.message || `Failed to load ${contextLabel}.`;
  }
}

/**
 * Subscribe to a user-scoped Firestore subcollection in real time with
 * metadata tracking (pending writes & local cache state), a 5-second initial
 * connection timeout, manual retry support, and automatic cleanup.
 */
export function useFirestoreCollection(
  userId,
  subcollection,
  orderField = "createdAt",
  orderDirection = "desc",
  queryLimit = null
) {
  const scopeKey = userId && db ? `${userId}:${subcollection}` : null;
  const [retryNonce, setRetryNonce] = useState(0);
  const attemptKey = scopeKey ? `${scopeKey}:${retryNonce}` : null;

  const [snapshotState, setSnapshotState] = useState({
    scopeKey: null,
    attemptKey: null,
    items: [],
    hasSnapshot: false,
    hasServerSnapshot: false,
    error: null,
    timedOut: false,
    hasPendingWrites: false,
    fromCache: false,
  });

  const retry = useCallback(() => {
    setRetryNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!scopeKey || !attemptKey || !userId || !db) {
      return;
    }

    let active = true;
    const colRef = collection(db, "users", userId, subcollection);
    const constraints = [];
    if (orderField) {
      constraints.push(orderBy(orderField, orderDirection));
    }
    if (typeof queryLimit === "number" && queryLimit > 0) {
      constraints.push(limit(queryLimit));
    }
    const q = query(colRef, ...constraints);

    const timeoutId = setTimeout(() => {
      if (!active) return;
      setSnapshotState((prev) => {
        const sameScope = prev.scopeKey === scopeKey;
        if (sameScope && prev.hasServerSnapshot) {
          return prev;
        }
        return {
          scopeKey,
          attemptKey,
          items: sameScope ? prev.items : [],
          hasSnapshot: sameScope ? prev.hasSnapshot : false,
          hasServerSnapshot: false,
          error: null,
          timedOut: true,
          hasPendingWrites: sameScope ? prev.hasPendingWrites : false,
          fromCache: sameScope ? prev.fromCache : false,
        };
      });
    }, INITIAL_LOAD_TIMEOUT_MS);

    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (!active) return;
        const fromCache = snapshot.metadata.fromCache;
        const hasPendingWrites = snapshot.metadata.hasPendingWrites;
        const docs = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          _hasPendingWrites: d.metadata.hasPendingWrites,
        }));

        if (!fromCache) {
          clearTimeout(timeoutId);
        }

        setSnapshotState((prev) => {
          const sameScope = prev.scopeKey === scopeKey;
          const hadServerSnapshot = sameScope ? prev.hasServerSnapshot : false;
          const sameAttempt = prev.attemptKey === attemptKey;
          return {
            scopeKey,
            attemptKey,
            items: docs,
            hasSnapshot: true,
            hasServerSnapshot: hadServerSnapshot || !fromCache,
            error: null,
            timedOut: !fromCache ? false : sameAttempt ? prev.timedOut : false,
            hasPendingWrites,
            fromCache,
          };
        });
      },
      (err) => {
        if (!active) return;
        clearTimeout(timeoutId);
        setSnapshotState((prev) => {
          const sameScope = prev.scopeKey === scopeKey;
          return {
            scopeKey,
            attemptKey,
            items: sameScope ? prev.items : [],
            hasSnapshot: sameScope ? prev.hasSnapshot : false,
            hasServerSnapshot: sameScope ? prev.hasServerSnapshot : false,
            error: formatFirestoreError(err, subcollection),
            timedOut: false,
            hasPendingWrites: sameScope ? prev.hasPendingWrites : false,
            fromCache: sameScope ? prev.fromCache : false,
          };
        });
      }
    );

    return () => {
      active = false;
      clearTimeout(timeoutId);
      unsubscribe();
    };
  }, [
    scopeKey,
    attemptKey,
    userId,
    subcollection,
    orderField,
    orderDirection,
    queryLimit,
  ]);

  if (!scopeKey) {
    return {
      items: [],
      loading: false,
      hasSnapshot: false,
      hasServerSnapshot: false,
      error: null,
      timedOut: false,
      hasPendingWrites: false,
      fromCache: false,
      retry,
    };
  }

  const isSameScope = snapshotState.scopeKey === scopeKey;
  const isSameAttempt = snapshotState.attemptKey === attemptKey;
  const items = isSameScope ? snapshotState.items : [];
  const hasSnapshot = isSameScope ? snapshotState.hasSnapshot : false;
  const hasServerSnapshot = isSameScope ? snapshotState.hasServerSnapshot : false;
  const error = isSameAttempt ? snapshotState.error : null;
  const timedOut = isSameAttempt ? snapshotState.timedOut : false;
  const hasPendingWrites = isSameScope ? snapshotState.hasPendingWrites : false;
  const fromCache = isSameScope ? snapshotState.fromCache : false;
  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;

  // Stop showing skeletons once server confirms, cached items arrive, offline
  // local cache resolves, or the initial 5s timeout/error fires.
  const loading =
    !error &&
    !timedOut &&
    !hasServerSnapshot &&
    !(hasSnapshot && (items.length > 0 || isOffline));

  return {
    items,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
  };
}
