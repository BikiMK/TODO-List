"use client";

import { useCallback } from "react";
import { useFirestoreCollection } from "./useFirestoreCollection";
import {
  createSubject,
  deleteSubject,
  updateSubject,
} from "@/services/firestoreService";
import { validateNamedEntity } from "@/utils/validation";

export function useSubjects(userId) {
  const { items: subjects, loading, error, hasPendingWrites, fromCache } =
    useFirestoreCollection(userId, "subjects", "name", "asc");

  const addSubject = useCallback(
    async ({ name, color }) => {
      if (!userId) throw new Error("Sign in to create subjects.");
      const check = validateNamedEntity(name, "Subject name");
      if (!check.valid) throw new Error(check.error);
      return createSubject(userId, { name: check.name, color });
    },
    [userId]
  );

  const editSubject = useCallback(
    async (subjectId, { name, color }) => {
      if (!userId) throw new Error("Sign in to update subjects.");
      const check = validateNamedEntity(name, "Subject name");
      if (!check.valid) throw new Error(check.error);
      return updateSubject(userId, subjectId, { name: check.name, color });
    },
    [userId]
  );

  const removeSubject = useCallback(
    async (subjectId) => {
      if (!userId) return;
      return deleteSubject(userId, subjectId);
    },
    [userId]
  );

  return {
    subjects,
    loading,
    error,
    hasPendingWrites,
    fromCache,
    addSubject,
    editSubject,
    removeSubject,
  };
}
