"use client";

import { useCallback } from "react";
import {
  formatFirestoreError,
  useFirestoreCollection,
} from "./useFirestoreCollection";
import {
  createStudyGoal,
  deleteStudyGoal,
  updateStudyGoal,
} from "@/services/firestoreService";
import { validateStudyGoalInput } from "@/utils/validation";

export function useStudyGoals(userId, onPendingWriteError) {
  const {
    items: studyGoals,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
  } = useFirestoreCollection(userId, "studyGoals", "createdAt", "desc");

  const handlePendingError = useCallback(
    (err) => {
      if (onPendingWriteError) {
        onPendingWriteError(formatFirestoreError(err, "study goals"));
      }
    },
    [onPendingWriteError]
  );

  const addStudyGoal = useCallback(
    async (input) => {
      if (!userId) throw new Error("Sign in to create study goals.");
      const check = validateStudyGoalInput(input);
      if (!check.valid) throw new Error(check.error);
      return createStudyGoal(userId, check.data, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  const editStudyGoal = useCallback(
    async (goalId, updates) => {
      if (!userId) throw new Error("Sign in to update study goals.");
      return updateStudyGoal(userId, goalId, updates, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  const removeStudyGoal = useCallback(
    async (goalId) => {
      if (!userId) return;
      return deleteStudyGoal(userId, goalId, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  return {
    studyGoals,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
    addStudyGoal,
    editStudyGoal,
    removeStudyGoal,
  };
}
