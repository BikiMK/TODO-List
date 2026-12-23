export const TRACKER_COUNTER_FIELDS = ["lecturesCompleted", "sectionalTests", "dpps"];

export const TRACKER_COLLECTIONS = {
  subjects: "trackerSubjects",
  topics: "trackerTopics",
  books: "trackerBooks",
  chapters: "trackerChapters",
};

export function isTrackerAllowedCounterField(field) {
  return TRACKER_COUNTER_FIELDS.includes(field);
}

export function clampNonNegInt(value, max = 99999) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(max, Math.floor(num)));
}

export function clampLectureTarget(value) {
  return clampNonNegInt(value, 9999);
}

export function clampLecturesCompleted(value, total) {
  const max = clampLectureTarget(total);
  return clampNonNegInt(value, max);
}

export function computeSafeCounterDelta(current, requestedDelta, { min = 0, max = Infinity } = {}) {
  const cur = Number.isFinite(Number(current)) ? Math.floor(Number(current)) : 0;
  const step = Number.isFinite(Number(requestedDelta)) ? Math.trunc(Number(requestedDelta)) : 0;
  if (step === 0) return 0;
  const next = Math.max(min, Math.min(max, cur + step));
  return next - cur;
}

export function computeLectureProgress(topics = []) {
  let completed = 0;
  let total = 0;
  for (const topic of topics) {
    if (!topic || topic.archived) continue;
    const tTotal = clampLectureTarget(topic.lecturesTotal);
    const tCompleted = clampLecturesCompleted(topic.lecturesCompleted, tTotal);
    completed += tCompleted;
    total += tTotal;
  }
  const pct = total > 0 ? Math.round((completed / total) * 100) : null;
  return { completed, total, pct };
}

export function computeTopicCompletion(topics = []) {
  const active = topics.filter((t) => t && !t.archived);
  const total = active.length;
  const done = active.filter((t) => Boolean(t.completed)).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : null;
  return { done, total, pct };
}

export function parseBulkChapterLines(rawText, existingChapters = []) {
  const existingSet = new Set(
    existingChapters
      .filter((c) => c && !c.archived && typeof c.title === "string")
      .map((c) => c.title.trim().toLowerCase())
  );
  const seenInBatch = new Set();
  const entries = [];
  let duplicateCount = 0;

  const lines = String(rawText || "").split(/\r?\n/);
  for (const rawLine of lines) {
    const cleaned = rawLine.trim().slice(0, 200);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (existingSet.has(key) || seenInBatch.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seenInBatch.add(key);
    entries.push(cleaned);
  }

  return { entries, duplicateCount };
}

/**
 * Computes book completion from leaf checklist items only so parent headings
 * that contain child subtopics are never double-counted.
 */
export function computeBookProgress(chapters = []) {
  const active = chapters.filter((c) => c && !c.archived);
  const parentIdsWithChildren = new Set();
  for (const chapter of active) {
    if (chapter.parentChapterId) {
      parentIdsWithChildren.add(chapter.parentChapterId);
    }
  }
  const completable = active.filter((c) => !parentIdsWithChildren.has(c.id));
  const total = completable.length;
  const completed = completable.filter((c) => Boolean(c.completed)).length;
  const revised = completable.filter((c) => Boolean(c.revised)).length;
  const remaining = Math.max(0, total - completed);
  const pct = total > 0 ? Math.round((completed / total) * 100) : null;

  return { total, completed, revised, remaining, pct };
}

export function buildTrackerOrderSwap(items = [], index, direction) {
  const targetIndex = index + direction;
  if (index < 0 || targetIndex < 0 || index >= items.length || targetIndex >= items.length) {
    return null;
  }
  const current = items[index];
  const neighbor = items[targetIndex];
  const currentOrder = Number.isInteger(current.order) ? current.order : index;
  const neighborOrder = Number.isInteger(neighbor.order) ? neighbor.order : targetIndex;
  const nextCurrentOrder = currentOrder === neighborOrder ? targetIndex : neighborOrder;
  const nextNeighborOrder = currentOrder === neighborOrder ? index : currentOrder;

  return [
    { id: current.id, order: nextCurrentOrder },
    { id: neighbor.id, order: nextNeighborOrder },
  ];
}

export function validateTrackerTopicPayload(topic) {
  const title = String(topic?.title || "").trim();
  if (!title || title.length > 150) return false;
  if (!topic?.subjectId || typeof topic.subjectId !== "string") return false;
  const lecturesTotal = clampLectureTarget(topic.lecturesTotal);
  const lecturesCompleted = clampLecturesCompleted(topic.lecturesCompleted, lecturesTotal);
  return (
    Number.isInteger(lecturesTotal) &&
    Number.isInteger(lecturesCompleted) &&
    lecturesCompleted >= 0 &&
    lecturesCompleted <= lecturesTotal
  );
}
