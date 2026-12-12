import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DEFAULT_TIMEZONE } from "@/utils/date";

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
        // Attach error handler so a late rejection never becomes unhandled
        trackedPromise.catch((err) => {
          if (onPendingError) onPendingError(err);
        });
        resolve({ pendingSync: true });
      }
    }, graceMs);
  });

  return Promise.race([trackedPromise, timeoutPromise]);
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

// --- Tasks ---

export async function createTask(userId, taskData, options) {
  const firestore = requireDb();
  const tasksCol = collection(firestore, "users", userId, "tasks");
  const docRef = doc(tasksCol);
  const { pendingSync } = await commitWrite(
    setDoc(docRef, {
      title: taskData.title,
      description: taskData.description || "",
      categoryId: taskData.categoryId || null,
      subjectId: taskData.subjectId || null,
      priority: taskData.priority || "medium",
      completed: false,
      dueDate: taskData.dueDate || null,
      subtasks: Array.isArray(taskData.subtasks) ? taskData.subtasks : [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      completedAt: null,
    }),
    options
  );
  return { id: docRef.id, pendingSync };
}

export async function updateTask(userId, taskId, updates, options) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  return commitWrite(
    updateDoc(taskRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    }),
    options
  );
}

export async function toggleTaskCompleted(userId, taskId, nextCompleted, options) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  return commitWrite(
    updateDoc(taskRef, {
      completed: Boolean(nextCompleted),
      completedAt: nextCompleted ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    }),
    options
  );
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

export async function deleteTask(userId, taskId, options) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  return commitWrite(deleteDoc(taskRef), options);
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
