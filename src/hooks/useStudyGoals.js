"use client";

import { useCallback } from "react";
import { useFirestoreCollection } from "./useFirestoreCollection";
import {
  createStudyGoal,
  deleteStudyGoal,
  updateStudyGoal,
} from "@/services/firestoreService";
import { validateStudyGoalInput } from "@/utils/validation";

export function useStudyGoals(userId) {
  const { items: studyGoals, loading, error, hasPendingWrites, fromCache } =
    useFirestoreCollection(userId, "studyGoals", "createdAt", "desc");

  const addStudyGoal = useCallback(
    async (input) => {
      if (!userId) throw new Error("Sign in to create study goals.");
      const check = validateStudyGoalInput(input);
      if (!check.valid) throw new Error(check.error);
      return createStudyGoal(userId, check.data);
    },
    [userId]
  );

  const editStudyGoal = useCallback(
    async (goalId, updates) => {
      if (!userId) throw new Error("Sign in to update study goals.");
      return updateStudyGoal(userId, goalId, updates);
    },
    [userId]
  );

  const removeStudyGoal = useCallback(
    async (goalId) => {
      if (!userId) return;
      return deleteStudyGoal(userId, goalId);
    },
    [userId]
  );

  return {
    studyGoals,
    loading,
    error,
    hasPendingWrites,
    fromCache,
    addStudyGoal,
    editStudyGoal,
    removeStudyGoal,
  };
}
