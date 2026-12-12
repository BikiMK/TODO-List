import {
  addDoc,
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

// --- User Profile & Settings ---

export async function ensureUserProfile(user, defaultTimezone = DEFAULT_TIMEZONE) {
  if (!user?.uid) return;
  const firestore = requireDb();
  const settingsRef = doc(firestore, "users", user.uid, "profile", "settings");
  await setDoc(
    settingsRef,
    {
      displayName: user.displayName || "FocusFlow User",
      email: user.email || "",
      photoURL: user.photoURL || "",
      timezone: defaultTimezone,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function updateUserSettings(userId, updates) {
  const firestore = requireDb();
  const settingsRef = doc(firestore, "users", userId, "profile", "settings");
  await setDoc(
    settingsRef,
    {
      ...updates,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

// --- Tasks ---

export async function createTask(userId, taskData) {
  const firestore = requireDb();
  const tasksCol = collection(firestore, "users", userId, "tasks");
  const docRef = await addDoc(tasksCol, {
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
  });
  return docRef.id;
}

export async function updateTask(userId, taskId, updates) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  await updateDoc(taskRef, {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function toggleTaskCompleted(userId, taskId, nextCompleted) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  await updateDoc(taskRef, {
    completed: Boolean(nextCompleted),
    completedAt: nextCompleted ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
  });
}

export async function updateTaskSubtasks(userId, taskId, subtasks) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  await updateDoc(taskRef, {
    subtasks,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteTask(userId, taskId) {
  const firestore = requireDb();
  const taskRef = doc(firestore, "users", userId, "tasks", taskId);
  await deleteDoc(taskRef);
}

// --- Categories ---

export async function createCategory(userId, { name, color }) {
  const firestore = requireDb();
  const col = collection(firestore, "users", userId, "categories");
  const docRef = await addDoc(col, {
    name,
    color: color || "#6366f1",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function updateCategory(userId, categoryId, updates) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "categories", categoryId);
  await updateDoc(ref, {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteCategory(userId, categoryId) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "categories", categoryId);
  await deleteDoc(ref);
}

// --- Subjects ---

export async function createSubject(userId, { name, color }) {
  const firestore = requireDb();
  const col = collection(firestore, "users", userId, "subjects");
  const docRef = await addDoc(col, {
    name,
    color: color || "#3b82f6",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function updateSubject(userId, subjectId, updates) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "subjects", subjectId);
  await updateDoc(ref, {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteSubject(userId, subjectId) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "subjects", subjectId);
  await deleteDoc(ref);
}

// --- Study Goals ---

export async function createStudyGoal(userId, goalData) {
  const firestore = requireDb();
  const col = collection(firestore, "users", userId, "studyGoals");
  const docRef = await addDoc(col, {
    title: goalData.title,
    targetCount: Number(goalData.targetCount) || 1,
    subjectId: goalData.subjectId || null,
    dateKey: goalData.dateKey,
    manualProgress: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function updateStudyGoal(userId, goalId, updates) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "studyGoals", goalId);
  await updateDoc(ref, {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteStudyGoal(userId, goalId) {
  const firestore = requireDb();
  const ref = doc(firestore, "users", userId, "studyGoals", goalId);
  await deleteDoc(ref);
}
