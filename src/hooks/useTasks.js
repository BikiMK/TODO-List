"use client";

import { useCallback } from "react";
import {
  formatFirestoreError,
  useFirestoreCollection,
} from "./useFirestoreCollection";
import {
  createTask,
  deleteTask,
  toggleTaskCompleted,
  updateTask,
  updateTaskSubtasks,
} from "@/services/firestoreService";
import { validateTaskInput } from "@/utils/validation";

export function useTasks(userId, onPendingWriteError) {
  const {
    items: tasks,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
  } = useFirestoreCollection(userId, "tasks", "createdAt", "desc");

  const handlePendingError = useCallback(
    (err) => {
      if (onPendingWriteError) {
        onPendingWriteError(formatFirestoreError(err, "tasks"));
      }
    },
    [onPendingWriteError]
  );

  const addTask = useCallback(
    async (input) => {
      if (!userId) throw new Error("Sign in to create tasks.");
      const result = validateTaskInput(input);
      if (!result.valid) {
        throw new Error(result.error);
      }
      return createTask(userId, result.data, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  const editTask = useCallback(
    async (taskId, input) => {
      if (!userId) throw new Error("Sign in to edit tasks.");
      const result = validateTaskInput(input);
      if (!result.valid) {
        throw new Error(result.error);
      }
      return updateTask(userId, taskId, result.data, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  const toggleComplete = useCallback(
    async (task) => {
      if (!userId) return;
      return toggleTaskCompleted(userId, task.id, !task.completed, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  const toggleSubtask = useCallback(
    async (task, subtaskId) => {
      if (!userId) return;
      const nextSubtasks = (task.subtasks || []).map((sub) =>
        sub.id === subtaskId ? { ...sub, completed: !sub.completed } : sub
      );
      return updateTaskSubtasks(userId, task.id, nextSubtasks, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  const removeTask = useCallback(
    async (taskId) => {
      if (!userId) return;
      return deleteTask(userId, taskId, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  return {
    tasks,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
    addTask,
    editTask,
    toggleComplete,
    toggleSubtask,
    removeTask,
  };
}
