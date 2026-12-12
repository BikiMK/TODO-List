"use client";

import { useCallback } from "react";
import {
  formatFirestoreError,
  useFirestoreCollection,
} from "./useFirestoreCollection";
import {
  createSubject,
  deleteSubject,
  updateSubject,
} from "@/services/firestoreService";
import { validateNamedEntity } from "@/utils/validation";

export function useSubjects(userId, onPendingWriteError) {
  const {
    items: subjects,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
  } = useFirestoreCollection(userId, "subjects", "name", "asc");

  const handlePendingError = useCallback(
    (err) => {
      if (onPendingWriteError) {
        onPendingWriteError(formatFirestoreError(err, "subjects"));
      }
    },
    [onPendingWriteError]
  );

  const addSubject = useCallback(
    async ({ name, color }) => {
      if (!userId) throw new Error("Sign in to create subjects.");
      const check = validateNamedEntity(name, "Subject name");
      if (!check.valid) throw new Error(check.error);
      return createSubject(
        userId,
        { name: check.name, color },
        { onPendingError: handlePendingError }
      );
    },
    [userId, handlePendingError]
  );

  const editSubject = useCallback(
    async (subjectId, { name, color }) => {
      if (!userId) throw new Error("Sign in to update subjects.");
      const check = validateNamedEntity(name, "Subject name");
      if (!check.valid) throw new Error(check.error);
      return updateSubject(
        userId,
        subjectId,
        { name: check.name, color },
        { onPendingError: handlePendingError }
      );
    },
    [userId, handlePendingError]
  );

  const removeSubject = useCallback(
    async (subjectId) => {
      if (!userId) return;
      return deleteSubject(userId, subjectId, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  return {
    subjects,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
    addSubject,
    editSubject,
    removeSubject,
  };
}
