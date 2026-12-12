"use client";

import { useCallback } from "react";
import { useFirestoreCollection } from "./useFirestoreCollection";
import {
  createCategory,
  deleteCategory,
  updateCategory,
} from "@/services/firestoreService";
import { validateNamedEntity } from "@/utils/validation";

export function useCategories(userId) {
  const { items: categories, loading, error, hasPendingWrites, fromCache } =
    useFirestoreCollection(userId, "categories", "name", "asc");

  const addCategory = useCallback(
    async ({ name, color }) => {
      if (!userId) throw new Error("Sign in to create categories.");
      const check = validateNamedEntity(name, "Category name");
      if (!check.valid) throw new Error(check.error);
      return createCategory(userId, { name: check.name, color });
    },
    [userId]
  );

  const editCategory = useCallback(
    async (categoryId, { name, color }) => {
      if (!userId) throw new Error("Sign in to update categories.");
      const check = validateNamedEntity(name, "Category name");
      if (!check.valid) throw new Error(check.error);
      return updateCategory(userId, categoryId, { name: check.name, color });
    },
    [userId]
  );

  const removeCategory = useCallback(
    async (categoryId) => {
      if (!userId) return;
      return deleteCategory(userId, categoryId);
    },
    [userId]
  );

  return {
    categories,
    loading,
    error,
    hasPendingWrites,
    fromCache,
    addCategory,
    editCategory,
    removeCategory,
  };
}
