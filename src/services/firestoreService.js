import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  DEFAULT_TIMEZONE,
  getDateKeyInTimezone,
  getTimezoneRangeUtcBounds,
} from "@/utils/date";
import {
  getTaskOriginalScheduledKey,
  getTaskScheduledDateKey,
} from "@/utils/history";

const MAX_HISTORY_ENTRIES = 50;

function requireDb() {
  if (!db) {
    throw new Error("Firestore is not initialized. Check your Firebase configuration.");
  }
  return db;
}

/**
 * Wait briefly for server acknowledgment so immediate permission/validation errors
 * surface in the form, while resolving optimistically when offline or blocked so
 * local persistent cache updates never leave UI buttons stuck disabled.
 */
async function commitWrite(writePromise, { onPendingError } = {}) {
  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
  const graceMs = isOffline ? 150 : 1500;

  let timerId = null;
  let settled = false;

  const trackedPromise = writePromise.then(
    (result) => {
      settled = true;
      if (timerId) clearTimeout(timerId);
      return { pendingSync: false, result };
    },
    (err) => {
      settled = true;
      if (timerId) clearTimeout(timerId);
      throw err;
    }
  );

  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(() => {
      if (!settled) {
        trackedPromise.catch((err) => {
          if (onPendingError) onPendingError(err);
        });
        resolve({ pendingSync: true });
      }
    }, graceMs);
  });

  return Promise.race([trackedPromise, timeoutPromise]);
}

function appendCappedHistory(existingList, entry) {
  const list = Array.isArray(existingList) ? [...existingList, entry] : [entry];
  if (list.length > MAX_HISTORY_ENTRIES) {
    return list.slice(list.length - MAX_HISTORY_ENTRIES);
  }
  return list;
}

// --- User Profile & Settings ---

export async function ensureUserProfile(user, defaultTimezone = DEFAULT_TIMEZONE) {
  if (!user?.uid) return;
  const firestore = requireDb();
  const settingsRef = doc(firestore, "users", user.uid, "profile", "settings");
  return commitWrite(
    setDoc(
      settingsRef,
      {
        displayName: user.displayName || "FocusFlow User",
        email: user.email || "",
        photoURL: user.photoURL || "",
        timezone: defaultTimezone,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
  );
}

export async function updateUserSettings(userId, updates, options) {
  const firestore = requireDb();
  const settingsRef = doc(firestore, "users", userId, "profile", "settings");
  return commitWrite(
    setDoc(
      settingsRef,
      {
        ...updates,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ),
    options
  );
}

// --- Tasks (with backward-compatible permanent historical fields) ---

export async function createTask(userId, taskData, options = {}) {
  const firestore = requireDb();
  const tasksCol = collection(firestore, "users", userId, "tasks");
  const docRef = doc(tasksCol);
  const dueDate = taskData.dueDate || null;

  const { pendingSync } = await commitWrite(
    setDoc(docRef, {
      title: taskData.title,
      description: taskData.description || "",
      categoryId: taskData.categoryId || null,
      subjectId: taskData.subjectId || null,
      priority: taskData.priority || "medium",
      completed: false,
      dueDate,
      scheduledDateKey: dueDate,
      originalScheduledDateKey: dueDate,
      completedDateKey: null,
      completedOnTime: null,
      archivedAt: null,
      deletedAt: null,
      completionHistory: [],
      rescheduleHistory: [],
      subtasks: Array.isArray(taskData.subtasks) ? taskData.subtasks : [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      completedAt: null,
    }),
    options
  );
  return { id: docRef.id, pendingSync };
}

export async function updateTask(userId, taskId, updates, options = {}) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  const timeZone = options.timeZone || DEFAULT_TIMEZONE;
  const prevTask = options.previousTask || null;

  const payload = {
    ...updates,
    updatedAt: serverTimestamp(),
  };

  if (Object.prototype.hasOwnProperty.call(updates, "dueDate")) {
    const nextDue = updates.dueDate || null;
    payload.scheduledDateKey = nextDue;

    if (prevTask) {
      const prevScheduled = getTaskScheduledDateKey(prevTask, timeZone);
      const existingOriginal = getTaskOriginalScheduledKey(prevTask, timeZone);

      // Preserve the very first scheduled date whenever an overdue/pending task is rescheduled
      payload.originalScheduledDateKey = existingOriginal || nextDue;

      if (prevScheduled !== nextDue) {
        payload.rescheduleHistory = appendCappedHistory(
          prevTask.rescheduleHistory,
          {
            fromDateKey: prevScheduled || null,
            toDateKey: nextDue,
            at: new Date().toISOString(),
          }
        );
      }

      if (prevTask.completed && prevTask.completedDateKey) {
        payload.completedOnTime =
          !nextDue || prevTask.completedDateKey <= nextDue;
      }
    } else if (nextDue) {
      payload.originalScheduledDateKey = nextDue;
    }
  }

  return commitWrite(updateDoc(taskRef, payload), options);
}

export async function toggleTaskCompleted(
  userId,
  taskId,
  nextCompleted,
  options = {}
) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  const timeZone = options.timeZone || DEFAULT_TIMEZONE;
  const task = options.task || null;
  const actionDateKey = getDateKeyInTimezone(new Date(), timeZone);
  const scheduledKey = task ? getTaskScheduledDateKey(task, timeZone) : null;
  const onTime = nextCompleted
    ? !scheduledKey || actionDateKey <= scheduledKey
    : null;

  const payload = {
    completed: Boolean(nextCompleted),
    completedAt: nextCompleted ? serverTimestamp() : null,
    completedDateKey: nextCompleted ? actionDateKey : null,
    completedOnTime: onTime,
    updatedAt: serverTimestamp(),
  };

  if (task) {
    if (scheduledKey && !task.scheduledDateKey) {
      payload.scheduledDateKey = scheduledKey;
    }
    if (scheduledKey && !task.originalScheduledDateKey) {
      payload.originalScheduledDateKey = scheduledKey;
    }
    payload.completionHistory = appendCappedHistory(task.completionHistory, {
      action: nextCompleted ? "completed" : "reopened",
      at: new Date().toISOString(),
      dateKey: actionDateKey,
      scheduledDateKey: scheduledKey || null,
      onTime,
    });
  }

  return commitWrite(updateDoc(taskRef, payload), options);
}

export async function updateTaskSubtasks(userId, taskId, subtasks, options) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  return commitWrite(
    updateDoc(taskRef, {
      subtasks,
      updatedAt: serverTimestamp(),
    }),
    options
  );
}

export async function archiveTask(userId, taskId, options) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  return commitWrite(
    updateDoc(taskRef, {
      archivedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    options
  );
}

export async function unarchiveTask(userId, taskId, options) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  return commitWrite(
    updateDoc(taskRef, {
      archivedAt: null,
      updatedAt: serverTimestamp(),
    }),
    options
  );
}

export async function softDeleteTask(userId, taskId, options) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  return commitWrite(
    updateDoc(taskRef, {
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    options
  );
}

export async function restoreTask(userId, taskId, options) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  return commitWrite(
    updateDoc(taskRef, {
      deletedAt: null,
      updatedAt: serverTimestamp(),
    }),
    options
  );
}

export async function deleteTask(userId, taskId, options) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  return commitWrite(deleteDoc(taskRef), options);
}

// --- Derived Daily Stats Cache (reconciled from tasks) ---

export async function upsertDailyStats(userId, dateKey, summary, options) {
  const firestore = requireDb();
  const statsRef = doc(firestore, "users", userId, "dailyStats", dateKey);
  return commitWrite(
    setDoc(
      statsRef,
      {
        dateKey,
        planned: Number(summary.planned) || 0,
        completedScheduled: Number(summary.completedScheduled) || 0,
        completedDuringDay: Number(summary.completedDuringDay) || 0,
        completedOnTime: Number(summary.completedOnTime) || 0,
        completedLate: Number(summary.completedLate) || 0,
        overdue: Number(summary.overdue) || 0,
        rescheduledFrom: Number(summary.rescheduledFrom) || 0,
        archived: Number(summary.archived) || 0,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ),
    options
  );
}

// --- Indexed Period-Scoped Historical Queries (Spark-plan optimized) ---

export async function fetchTasksForDateRange(
  userId,
  startKey,
  endKey,
  timeZone = DEFAULT_TIMEZONE
) {
  const firestore = requireDb();
  const tasksCol = collection(firestore, "users", userId, "tasks");
  const { start, end } = getTimezoneRangeUtcBounds(startKey, endKey, timeZone);
  const startTs = Timestamp.fromDate(start);
  const endTs = Timestamp.fromDate(end);

  const dueQuery = query(
    tasksCol,
    where("dueDate", ">=", startKey),
    where("dueDate", "<=", endKey),
    orderBy("dueDate", "asc")
  );
  const completedQuery = query(
    tasksCol,
    where("completedAt", ">=", startTs),
    where("completedAt", "<=", endTs),
    orderBy("completedAt", "asc")
  );
  const originalScheduledQuery = query(
    tasksCol,
    where("originalScheduledDateKey", ">=", startKey),
    where("originalScheduledDateKey", "<=", endKey),
    orderBy("originalScheduledDateKey", "asc")
  );

  const [dueSnap, completedSnap, originalSnap] = await Promise.all([
    getDocs(dueQuery),
    getDocs(completedQuery),
    getDocs(originalScheduledQuery),
  ]);

  const merged = new Map();
  for (const snap of [dueSnap, completedSnap, originalSnap]) {
    for (const d of snap.docs) {
      merged.set(d.id, {
        id: d.id,
        ...d.data(),
        _hasPendingWrites: d.metadata.hasPendingWrites,
      });
    }
  }
  return Array.from(merged.values());
}

export async function fetchDailyStatsForRange(userId, startKey, endKey) {
  const firestore = requireDb();
  const col = collection(firestore, "users", userId, "dailyStats");
  const q = query(
    col,
    where("dateKey", ">=", startKey),
    where("dateKey", "<=", endKey),
    orderBy("dateKey", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function fetchCompletedTasksPage(
  userId,
  pageSize = 25,
  cursorDoc = null
) {
  const firestore = requireDb();
  const tasksCol = collection(firestore, "users", userId, "tasks");
  const constraints = [
    where("completed", "==", true),
    orderBy("completedAt", "desc"),
    limit(pageSize),
  ];
  if (cursorDoc) {
    constraints.splice(2, 0, startAfter(cursorDoc));
  }
  const snap = await getDocs(query(tasksCol, ...constraints));
  return {
    items: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
    lastDoc: snap.docs[snap.docs.length - 1] || null,
    hasMore: snap.docs.length === pageSize,
  };
}

// --- Categories ---

export async function createCategory(userId, { name, color }, options) {
  const firestore = requireDb();
  const col = collection(firestore, "users", userId, "categories");
  const docRef = doc(col);
  const { pendingSync } = await commitWrite(
    setDoc(docRef, {
      name,
      color: color || "#6366f1",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    options
  );
  return { id: docRef.id, pendingSync };
}

export async function updateCategory(userId, categoryId, updates, options) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "categories", categoryId);
  return commitWrite(
    updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp(),
    }),
    options
  );
}

export async function deleteCategory(userId, categoryId, options) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "categories", categoryId);
  return commitWrite(deleteDoc(ref), options);
}

// --- Subjects ---

export async function createSubject(userId, { name, color }, options) {
  const firestore = requireDb();
  const col = collection(firestore, "users", userId, "subjects");
  const docRef = doc(col);
  const { pendingSync } = await commitWrite(
    setDoc(docRef, {
      name,
      color: color || "#3b82f6",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    options
  );
  return { id: docRef.id, pendingSync };
}

export async function updateSubject(userId, subjectId, updates, options) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "subjects", subjectId);
  return commitWrite(
    updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp(),
    }),
    options
  );
}

export async function deleteSubject(userId, subjectId, options) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "subjects", subjectId);
  return commitWrite(deleteDoc(ref), options);
}

// --- Study Goals ---

export async function createStudyGoal(userId, goalData, options) {
  const firestore = requireDb();
  const col = collection(firestore, "users", userId, "studyGoals");
  const docRef = doc(col);
  const { pendingSync } = await commitWrite(
    setDoc(docRef, {
      title: goalData.title,
      targetCount: Number(goalData.targetCount) || 1,
      subjectId: goalData.subjectId || null,
      dateKey: goalData.dateKey,
      manualProgress: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    options
  );
  return { id: docRef.id, pendingSync };
}

export async function updateStudyGoal(userId, goalId, updates, options) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "studyGoals", goalId);
  return commitWrite(
    updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp(),
    }),
    options
  );
}

export async function deleteStudyGoal(userId, goalId, options) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "studyGoals", goalId);
  return commitWrite(deleteDoc(ref), options);
}
