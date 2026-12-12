"use client";

import { useCallback, useMemo } from "react";
import {
  formatFirestoreError,
  useFirestoreCollection,
} from "./useFirestoreCollection";
import {
  archiveTask as archiveTaskDoc,
  createTask,
  deleteTask,
  restoreTask as restoreTaskDoc,
  softDeleteTask as softDeleteTaskDoc,
  toggleTaskCompleted,
  unarchiveTask as unarchiveTaskDoc,
  updateTask,
  updateTaskSubtasks,
} from "@/services/firestoreService";
import { DEFAULT_TIMEZONE } from "@/utils/date";
import { validateTaskInput } from "@/utils/validation";

const STARTUP_TASK_LIMIT = 150;

export function useTasks(
  userId,
  onPendingWriteError,
  timeZone = DEFAULT_TIMEZONE
) {
  const {
    items: rawTasks,
    loading,
    hasSnapshot,
    hasServerSnapshot,
    error,
    timedOut,
    hasPendingWrites,
    fromCache,
    retry,
  } = useFirestoreCollection(
    userId,
    "tasks",
    "createdAt",
    "desc",
    STARTUP_TASK_LIMIT
  );

  const tasks = useMemo(
    () => rawTasks.filter((t) => !t.deletedAt && !t.archivedAt),
    [rawTasks]
  );

  const archivedTasks = useMemo(
    () => rawTasks.filter((t) => !t.deletedAt && Boolean(t.archivedAt)),
    [rawTasks]
  );

  const allNonDeletedTasks = useMemo(
    () => rawTasks.filter((t) => !t.deletedAt),
    [rawTasks]
  );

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
        timeZone,
      });
    },
    [userId, handlePendingError, timeZone]
  );

  const editTask = useCallback(
    async (taskId, input, previousTask = null) => {
      if (!userId) throw new Error("Sign in to edit tasks.");
      const result = validateTaskInput(input);
      if (!result.valid) {
        throw new Error(result.error);
      }
      const prev =
        previousTask || rawTasks.find((t) => t.id === taskId) || null;
      return updateTask(userId, taskId, result.data, {
        onPendingError: handlePendingError,
        previousTask: prev,
        timeZone,
      });
    },
    [userId, handlePendingError, rawTasks, timeZone]
  );

  const toggleComplete = useCallback(
    async (task) => {
      if (!userId) return;
      return toggleTaskCompleted(userId, task.id, !task.completed, {
        onPendingError: handlePendingError,
        task,
        timeZone,
      });
    },
    [userId, handlePendingError, timeZone]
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

  const archiveTask = useCallback(
    async (taskId) => {
      if (!userId) return;
      return archiveTaskDoc(userId, taskId, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  const unarchiveTask = useCallback(
    async (taskId) => {
      if (!userId) return;
      return unarchiveTaskDoc(userId, taskId, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  const softDeleteTask = useCallback(
    async (taskId) => {
      if (!userId) return;
      return softDeleteTaskDoc(userId, taskId, {
        onPendingError: handlePendingError,
      });
    },
    [userId, handlePendingError]
  );

  const restoreTask = useCallback(
    async (taskId) => {
      if (!userId) return;
      return restoreTaskDoc(userId, taskId, {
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
    archivedTasks,
    allNonDeletedTasks,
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
    archiveTask,
    unarchiveTask,
    softDeleteTask,
    restoreTask,
    removeTask,
  };
}
