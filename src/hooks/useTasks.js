"use client";

import { useCallback } from "react";
import { useFirestoreCollection } from "./useFirestoreCollection";
import {
  createTask,
  deleteTask,
  toggleTaskCompleted,
  updateTask,
  updateTaskSubtasks,
} from "@/services/firestoreService";
import { validateTaskInput } from "@/utils/validation";

export function useTasks(userId) {
  const { items: tasks, loading, error, hasPendingWrites, fromCache } =
    useFirestoreCollection(userId, "tasks", "createdAt", "desc");

  const addTask = useCallback(
    async (input) => {
      if (!userId) throw new Error("Sign in to create tasks.");
      const result = validateTaskInput(input);
      if (!result.valid) {
        throw new Error(result.error);
      }
      return createTask(userId, result.data);
    },
    [userId]
  );

  const editTask = useCallback(
    async (taskId, input) => {
      if (!userId) throw new Error("Sign in to edit tasks.");
      const result = validateTaskInput(input);
      if (!result.valid) {
        throw new Error(result.error);
      }
      return updateTask(userId, taskId, result.data);
    },
    [userId]
  );

  const toggleComplete = useCallback(
    async (task) => {
      if (!userId) return;
      return toggleTaskCompleted(userId, task.id, !task.completed);
    },
    [userId]
  );

  const toggleSubtask = useCallback(
    async (task, subtaskId) => {
      if (!userId) return;
      const nextSubtasks = (task.subtasks || []).map((sub) =>
        sub.id === subtaskId ? { ...sub, completed: !sub.completed } : sub
      );
      return updateTaskSubtasks(userId, task.id, nextSubtasks);
    },
    [userId]
  );

  const removeTask = useCallback(
    async (taskId) => {
      if (!userId) return;
      return deleteTask(userId, taskId);
    },
    [userId]
  );

  return {
    tasks,
    loading,
    error,
    hasPendingWrites,
    fromCache,
    addTask,
    editTask,
    toggleComplete,
    toggleSubtask,
    removeTask,
  };
}
