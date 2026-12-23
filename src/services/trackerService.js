import {
  collection,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  TRACKER_COLLECTIONS,
  clampLectureTarget,
  clampLecturesCompleted,
  clampNonNegInt,
  computeSafeCounterDelta,
  isTrackerAllowedCounterField,
} from "@/utils/tracker";

const MAX_BATCH_SIZE = 400;

function requireDb() {
  if (!db) {
    throw new Error("Firestore is not initialized.");
  }
  return db;
}

function userCol(userId, colName) {
  return collection(requireDb(), "users", userId, colName);
}

function userDoc(userId, colName, docId) {
  return doc(requireDb(), "users", userId, colName, docId);
}

function makeStableId(prefix) {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return `${prefix}_${rand}`;
}

// ---------------------------------------------------------------------------
// Subjects
// ---------------------------------------------------------------------------

export async function createTrackerSubject(userId, { name, order = 0 }) {
  const cleanedName = String(name || "").trim().slice(0, 100);
  if (!userId || !cleanedName) {
    throw new Error("Subject name is required.");
  }
  const id = makeStableId("subj");
  await setDoc(userDoc(userId, TRACKER_COLLECTIONS.subjects, id), {
    name: cleanedName,
    order: clampNonNegInt(order),
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return id;
}

export async function updateTrackerSubject(userId, subjectId, updates) {
  if (!userId || !subjectId) return;
  const payload = { updatedAt: serverTimestamp() };
  if (updates.name !== undefined) {
    const cleaned = String(updates.name || "").trim().slice(0, 100);
    if (!cleaned) throw new Error("Subject name is required.");
    payload.name = cleaned;
  }
  if (updates.order !== undefined) {
    payload.order = clampNonNegInt(updates.order);
  }
  if (updates.archived !== undefined) {
    payload.archived = Boolean(updates.archived);
  }
  await updateDoc(userDoc(userId, TRACKER_COLLECTIONS.subjects, subjectId), payload);
}

export async function swapTrackerOrder(userId, colName, swapPair) {
  if (!userId || !Array.isArray(swapPair) || swapPair.length !== 2) return;
  const batch = writeBatch(requireDb());
  for (const item of swapPair) {
    batch.update(userDoc(userId, colName, item.id), {
      order: clampNonNegInt(item.order),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

// ---------------------------------------------------------------------------
// Topics (exactly 3 default counters: lectures, sectionalTests, dpps)
// ---------------------------------------------------------------------------

export async function createTrackerTopic(
  userId,
  { subjectId, title, lecturesTotal = 10, notes = "", order = 0 }
) {
  const cleanedTitle = String(title || "").trim().slice(0, 150);
  if (!userId || !subjectId || !cleanedTitle) {
    throw new Error("Subject and topic title are required.");
  }
  const id = makeStableId("topic");
  await setDoc(userDoc(userId, TRACKER_COLLECTIONS.topics, id), {
    subjectId,
    title: cleanedTitle,
    lecturesCompleted: 0,
    lecturesTotal: clampLectureTarget(lecturesTotal),
    sectionalTests: 0,
    dpps: 0,
    completed: false,
    notes: String(notes || "").trim().slice(0, 2000),
    order: clampNonNegInt(order),
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return id;
}

export async function updateTrackerTopic(userId, topicId, updates) {
  if (!userId || !topicId) return;
  const payload = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) {
    const cleaned = String(updates.title || "").trim().slice(0, 150);
    if (!cleaned) throw new Error("Topic title is required.");
    payload.title = cleaned;
  }
  if (updates.lecturesTotal !== undefined) {
    payload.lecturesTotal = clampLectureTarget(updates.lecturesTotal);
  }
  if (updates.lecturesCompleted !== undefined) {
    const target =
      updates.lecturesTotal !== undefined
        ? clampLectureTarget(updates.lecturesTotal)
        : clampLectureTarget(updates._currentTotal ?? 9999);
    payload.lecturesCompleted = clampLecturesCompleted(updates.lecturesCompleted, target);
  }
  if (updates.sectionalTests !== undefined) {
    payload.sectionalTests = clampNonNegInt(updates.sectionalTests);
  }
  if (updates.dpps !== undefined) {
    payload.dpps = clampNonNegInt(updates.dpps);
  }
  if (updates.completed !== undefined) {
    payload.completed = Boolean(updates.completed);
  }
  if (updates.notes !== undefined) {
    payload.notes = String(updates.notes || "").trim().slice(0, 2000);
  }
  if (updates.order !== undefined) {
    payload.order = clampNonNegInt(updates.order);
  }
  if (updates.archived !== undefined) {
    payload.archived = Boolean(updates.archived);
  }
  await updateDoc(userDoc(userId, TRACKER_COLLECTIONS.topics, topicId), payload);
}

/**
 * Atomic Firestore increment with strict field whitelist and local bounds.
 * Does NOT pre-read the document and does NOT auto-retry uncertain writes.
 */
export async function incrementTrackerTopicCounter(userId, topic, field, delta) {
  if (!userId || !topic?.id || !isTrackerAllowedCounterField(field)) {
    return false;
  }
  const max =
    field === "lecturesCompleted"
      ? clampLectureTarget(topic.lecturesTotal)
      : 99999;
  const safeDelta = computeSafeCounterDelta(topic[field], delta, { min: 0, max });
  if (safeDelta === 0) return false;

  await updateDoc(userDoc(userId, TRACKER_COLLECTIONS.topics, topic.id), {
    [field]: increment(safeDelta),
    updatedAt: serverTimestamp(),
  });
  return true;
}

// ---------------------------------------------------------------------------
// Books & Chapters
// ---------------------------------------------------------------------------

export async function createTrackerBook(userId, { title, author = "", order = 0 }) {
  const cleanedTitle = String(title || "").trim().slice(0, 200);
  if (!userId || !cleanedTitle) {
    throw new Error("Book title is required.");
  }
  const id = makeStableId("book");
  await setDoc(userDoc(userId, TRACKER_COLLECTIONS.books, id), {
    title: cleanedTitle,
    author: String(author || "").trim().slice(0, 120),
    order: clampNonNegInt(order),
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return id;
}

export async function updateTrackerBook(userId, bookId, updates) {
  if (!userId || !bookId) return;
  const payload = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) {
    const cleaned = String(updates.title || "").trim().slice(0, 200);
    if (!cleaned) throw new Error("Book title is required.");
    payload.title = cleaned;
  }
  if (updates.author !== undefined) {
    payload.author = String(updates.author || "").trim().slice(0, 120);
  }
  if (updates.order !== undefined) {
    payload.order = clampNonNegInt(updates.order);
  }
  if (updates.archived !== undefined) {
    payload.archived = Boolean(updates.archived);
  }
  await updateDoc(userDoc(userId, TRACKER_COLLECTIONS.books, bookId), payload);
}

export async function createTrackerChapter(
  userId,
  { bookId, parentChapterId = null, title, notes = "", order = 0 }
) {
  const cleanedTitle = String(title || "").trim().slice(0, 200);
  if (!userId || !bookId || !cleanedTitle) {
    throw new Error("Book and chapter title are required.");
  }
  const id = makeStableId("chap");
  await setDoc(userDoc(userId, TRACKER_COLLECTIONS.chapters, id), {
    bookId,
    parentChapterId: parentChapterId || null,
    title: cleanedTitle,
    completed: false,
    revised: false,
    notes: String(notes || "").trim().slice(0, 2000),
    order: clampNonNegInt(order),
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return id;
}

export async function bulkAddTrackerChapters(
  userId,
  bookId,
  titles,
  startOrder = 0,
  parentChapterId = null
) {
  if (!userId || !bookId || !Array.isArray(titles) || titles.length === 0) {
    return 0;
  }
  const firestore = requireDb();
  let order = clampNonNegInt(startOrder);
  let written = 0;

  for (let i = 0; i < titles.length; i += MAX_BATCH_SIZE) {
    const chunk = titles.slice(i, i + MAX_BATCH_SIZE);
    const batch = writeBatch(firestore);
    for (const rawTitle of chunk) {
      const cleaned = String(rawTitle || "").trim().slice(0, 200);
      if (!cleaned) continue;
      const id = makeStableId("chap");
      batch.set(doc(userCol(userId, TRACKER_COLLECTIONS.chapters), id), {
        bookId,
        parentChapterId: parentChapterId || null,
        title: cleaned,
        completed: false,
        revised: false,
        notes: "",
        order,
        archived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      order += 1;
      written += 1;
    }
    await batch.commit();
  }
  return written;
}

export async function updateTrackerChapter(userId, chapterId, updates) {
  if (!userId || !chapterId) return;
  const payload = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) {
    const cleaned = String(updates.title || "").trim().slice(0, 200);
    if (!cleaned) throw new Error("Chapter title is required.");
    payload.title = cleaned;
  }
  if (updates.completed !== undefined) {
    payload.completed = Boolean(updates.completed);
  }
  if (updates.revised !== undefined) {
    payload.revised = Boolean(updates.revised);
  }
  if (updates.notes !== undefined) {
    payload.notes = String(updates.notes || "").trim().slice(0, 2000);
  }
  if (updates.order !== undefined) {
    payload.order = clampNonNegInt(updates.order);
  }
  if (updates.archived !== undefined) {
    payload.archived = Boolean(updates.archived);
  }
  await updateDoc(userDoc(userId, TRACKER_COLLECTIONS.chapters, chapterId), payload);
}
