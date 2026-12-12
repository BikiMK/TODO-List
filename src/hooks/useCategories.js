"use client";

import { useCallback } from "react";
import {
  formatFirestoreError,
  useFirestoreCollection,
} from "./useFirestoreCollection";
import {
  createCategory,
  deleteCategory,
  updateCategory,
} from "@/services/firestoreService";
import { validateNamedEntity } from "@/utils/validation";

export function useCategories(userId, onPendingWriteError) {
  const {
    items: categories,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
  } = useFirestoreCollection(userId, "categories", "name", "asc");

  const handlePendingError = useCallback(
    (err) => {
      if (onPendingWriteError) {
        onPendingWriteError(formatFirestoreError(err, "categories"));
      }
    },
    [onPendingWriteError]
  );

  const addCategory = useCallback(
    async ({ name, color }) => {
      if (!userId) throw new Error("Sign in to create categories.");
      const check = validateNamedEntity(name, "Category name");
      if (!check.valid) throw new Error(check.error);
      return createCategory(
        userId,
        { name: check.name, color },
        { onPendingError: handlePendingError }
      );
    },
    [userId, handlePendingError]
  );

  const editCategory = useCallback(
    async (categoryId, { name, color }) => {
      if (!userId) throw new Error("Sign in to update categories.");
      const check = validateNamedEntity(name, "Category name");
      if (!check.valid) throw new Error(check.error);
      return updateCategory(
        userId,
        categoryId,
        { name: check.name, color },
        { onPendingError: handlePendingError }
      );
    },
    [userId, handlePendingError]
  );

  const removeCategory = useCallback(
    async (categoryId) => {
      if (!userId) return;
      return deleteCategory(userId, categoryId, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  return {
    categories,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
    addCategory,
    editCategory,
    removeCategory,
  };
}
