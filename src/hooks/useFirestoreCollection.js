"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Subscribe to a user-scoped Firestore subcollection in real time with
 * metadata tracking (pending writes & local cache state) and automatic cleanup.
 */
export function useFirestoreCollection(
  userId,
  subcollection,
  orderField = "createdAt",
  orderDirection = "desc"
) {
  const scopeKey = userId && db ? `${userId}:${subcollection}` : null;

  const [snapshotState, setSnapshotState] = useState({
    scopeKey: null,
    items: [],
    error: null,
    hasPendingWrites: false,
    fromCache: false,
  });

  useEffect(() => {
    if (!scopeKey || !userId || !db) {
      return;
    }

    const colRef = collection(db, "users", userId, subcollection);
    const q = orderField
      ? query(colRef, orderBy(orderField, orderDirection))
      : query(colRef);

    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        const docs = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));
        setSnapshotState({
          scopeKey,
          items: docs,
          error: null,
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
          fromCache: snapshot.metadata.fromCache,
        });
      },
      (err) => {
        setSnapshotState({
          scopeKey,
          items: [],
          error: err.message || `Failed to load ${subcollection}.`,
          hasPendingWrites: false,
          fromCache: false,
        });
      }
    );

    return () => unsubscribe();
  }, [scopeKey, userId, subcollection, orderField, orderDirection]);

  if (!scopeKey) {
    return {
      items: [],
      loading: false,
      error: null,
      hasPendingWrites: false,
      fromCache: false,
    };
  }

  const isSyncedScope = snapshotState.scopeKey === scopeKey;

  return {
    items: isSyncedScope ? snapshotState.items : [],
    loading: !isSyncedScope,
    error: isSyncedScope ? snapshotState.error : null,
    hasPendingWrites: isSyncedScope ? snapshotState.hasPendingWrites : false,
    fromCache: isSyncedScope ? snapshotState.fromCache : false,
  };
}
