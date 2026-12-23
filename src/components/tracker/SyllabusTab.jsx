"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  FileText,
  Layers,
  Minus,
  MoreVertical,
  Plus,
  Trash2,
} from "lucide-react";
import TrackerDialog from "./TrackerDialog";
import EmptyState from "@/components/ui/EmptyState";
import {
  TRACKER_COLLECTIONS,
  buildTrackerOrderSwap,
  clampLectureTarget,
  clampLecturesCompleted,
  clampNonNegInt,
  computeLectureProgress,
  computeTopicCompletion,
} from "@/utils/tracker";
import {
  createTrackerSubject,
  createTrackerTopic,
  incrementTrackerTopicCounter,
  swapTrackerOrder,
  updateTrackerSubject,
  updateTrackerTopic,
} from "@/services/trackerService";
import {
  useTrackerSubjects,
  useTrackerTopicsForSubject,
} from "@/hooks/useStudyTrackerData";

function SubjectFormModal({ open, initialSubject, onClose, onSave }) {
  const [name, setName] = useState(initialSubject?.name || "");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(name.trim());
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <TrackerDialog
      open={open}
      onClose={onClose}
      title={initialSubject ? "Rename Subject" : "Add Subject"}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="tracker-subject-form"
            disabled={saving || !name.trim()}
            className="flex-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : initialSubject ? "Save" : "Add Subject"}
          </button>
        </>
      }
    >
      <form id="tracker-subject-form" onSubmit={handleSubmit} className="space-y-3">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Subject Name
          <input
            type="text"
            required
            autoFocus
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Quantitative Aptitude"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
          />
        </label>
      </form>
    </TrackerDialog>
  );
}

function TopicFormModal({ open, initialTopic, subjectName, onClose, onSave }) {
  const [title, setTitle] = useState(initialTopic?.title || "");
  const [lecturesCompleted, setLecturesCompleted] = useState(
    String(initialTopic?.lecturesCompleted ?? 0)
  );
  const [lecturesTotal, setLecturesTotal] = useState(
    String(initialTopic?.lecturesTotal ?? 10)
  );
  const [sectionalTests, setSectionalTests] = useState(
    String(initialTopic?.sectionalTests ?? 0)
  );
  const [dpps, setDpps] = useState(String(initialTopic?.dpps ?? 0));
  const [notes, setNotes] = useState(initialTopic?.notes || "");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const target = clampLectureTarget(lecturesTotal);
      const completed = clampLecturesCompleted(lecturesCompleted, target);
      await onSave({
        title: title.trim(),
        lecturesTotal: target,
        lecturesCompleted: completed,
        sectionalTests: clampNonNegInt(sectionalTests),
        dpps: clampNonNegInt(dpps),
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <TrackerDialog
      open={open}
      onClose={onClose}
      title={initialTopic ? "Edit Topic" : `Add Topic · ${subjectName}`}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="tracker-topic-form"
            disabled={saving || !title.trim()}
            className="flex-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : initialTopic ? "Save" : "Add Topic"}
          </button>
        </>
      }
    >
      <form id="tracker-topic-form" onSubmit={handleSubmit} className="space-y-3">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Topic Name
          <input
            type="text"
            required
            autoFocus
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Percentage"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
          />
        </label>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Lectures Done
            <input
              type="number"
              min={0}
              max={Math.max(0, Number(lecturesTotal) || 0)}
              value={lecturesCompleted}
              onChange={(e) => setLecturesCompleted(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Lecture Target
            <input
              type="number"
              min={0}
              max={9999}
              value={lecturesTotal}
              onChange={(e) => setLecturesTotal(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Sectional Tests
            <input
              type="number"
              min={0}
              max={99999}
              value={sectionalTests}
              onChange={(e) => setSectionalTests(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            DPPs
            <input
              type="number"
              min={0}
              max={99999}
              value={dpps}
              onChange={(e) => setDpps(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
            />
          </label>
        </div>

        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Notes (optional)
          <textarea
            rows={2}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Key formulas, weak areas..."
            className="mt-1 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100"
          />
        </label>
      </form>
    </TrackerDialog>
  );
}

function SubjectTopicsPanel({ userId, subject, refreshTrigger, onError }) {
  const { items: topics, loading, error } = useTrackerTopicsForSubject(
    userId,
    subject.id,
    true,
    refreshTrigger
  );
  const [topicModal, setTopicModal] = useState(null); // null | { mode: "create" } | { mode: "edit", topic }
  const [openMenuId, setOpenMenuId] = useState(null);
  const [expandedNotesId, setExpandedNotesId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const lectureStats = useMemo(() => computeLectureProgress(topics), [topics]);
  const topicStats = useMemo(() => computeTopicCompletion(topics), [topics]);

  const runAction = async (fn) => {
    try {
      await fn();
    } catch (err) {
      onError?.(err?.message || "Failed to update topic.");
    }
  };

  const handleSaveTopic = async (data) => {
    if (topicModal?.mode === "edit" && topicModal.topic) {
      await runAction(() =>
        updateTrackerTopic(userId, topicModal.topic.id, {
          ...data,
          _currentTotal: topicModal.topic.lecturesTotal,
        })
      );
    } else {
      await runAction(() =>
        createTrackerTopic(userId, {
          subjectId: subject.id,
          title: data.title,
          lecturesTotal: data.lecturesTotal,
          notes: data.notes,
          order: topics.length,
        })
      );
    }
  };

  const handleMoveTopic = (index, direction) => {
    const swap = buildTrackerOrderSwap(topics, index, direction);
    if (!swap) return;
    setOpenMenuId(null);
    runAction(() => swapTrackerOrder(userId, TRACKER_COLLECTIONS.topics, swap));
  };

  const displayError = error;

  return (
    <div className="space-y-2.5 border-t border-slate-100 bg-slate-50/60 p-2.5 dark:border-white/[0.06] dark:bg-[#11141c]">
      {/* Separate Lecture % vs Topic Completion % */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            Lectures:{" "}
            <strong className="text-indigo-600 dark:text-indigo-400">
              {lectureStats.pct !== null ? `${lectureStats.pct}%` : "N/A"}
            </strong>{" "}
            ({lectureStats.completed}/{lectureStats.total})
          </span>
          <span className="tabular-nums">
            Topics:{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {topicStats.pct !== null ? `${topicStats.pct}%` : "N/A"}
            </strong>{" "}
            ({topicStats.done}/{topicStats.total})
          </span>
        </div>

        <button
          type="button"
          onClick={() => setTopicModal({ mode: "create" })}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3 w-3" />
          <span>Add Topic</span>
        </button>
      </div>

      {displayError && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-600 dark:text-rose-300">
          {displayError}
        </p>
      )}

      {loading && topics.length === 0 ? (
        <div className="h-14 animate-pulse rounded-xl border border-slate-200/70 bg-white dark:border-white/10 dark:bg-[#161920]" />
      ) : topics.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400 dark:border-white/10">
          No topics yet. Tap &ldquo;Add Topic&rdquo; to start tracking.
        </p>
      ) : (
        <div className="space-y-2">
          {topics.map((topic, tIdx) => {
            const lecDone = clampLecturesCompleted(
              topic.lecturesCompleted,
              topic.lecturesTotal
            );
            const lecTotal = clampLectureTarget(topic.lecturesTotal);
            const secCount = clampNonNegInt(topic.sectionalTests);
            const dppCount = clampNonNegInt(topic.dpps);
            const menuOpen = openMenuId === topic.id;
            const notesOpen = expandedNotesId === topic.id;

            return (
              <div
                key={topic.id}
                className="rounded-xl border border-slate-200/80 bg-white p-2.5 dark:border-white/10 dark:bg-[#161920]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        runAction(() =>
                          updateTrackerTopic(userId, topic.id, {
                            completed: !topic.completed,
                          })
                        )
                      }
                      aria-label={
                        topic.completed
                          ? `Mark ${topic.title} incomplete`
                          : `Mark ${topic.title} completed`
                      }
                      className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition ${
                        topic.completed
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-300 dark:border-white/20"
                      }`}
                    >
                      {topic.completed && <Check className="h-3 w-3" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-xs font-semibold ${
                          topic.completed
                            ? "text-slate-400 line-through"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {topic.title}
                      </p>
                    </div>
                  </div>

                  <div className="relative flex shrink-0 items-center gap-0.5">
                    {topic.notes && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedNotesId(notesOpen ? null : topic.id)
                        }
                        aria-label="Toggle notes"
                        className="rounded-lg p-1 text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                      >
                        <FileText className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setOpenMenuId(menuOpen ? null : topic.id)}
                      aria-label={`Options for ${topic.title}`}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>

                    {menuOpen && (
                      <div className="absolute right-0 top-7 z-20 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-white/10 dark:bg-[#1a1e28]">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setTopicModal({ mode: "edit", topic });
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={tIdx === 0}
                          onClick={() => handleMoveTopic(tIdx, -1)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                          <span>Move Up</span>
                        </button>
                        <button
                          type="button"
                          disabled={tIdx === topics.length - 1}
                          onClick={() => handleMoveTopic(tIdx, 1)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                          <span>Move Down</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setDeleteTarget(topic);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {notesOpen && topic.notes && (
                  <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:bg-white/[0.04] dark:text-slate-300">
                    {topic.notes}
                  </p>
                )}

                {/* Strictly 3 default counters: Lectures, Sectional Tests, DPP */}
                <div className="mt-2.5 grid grid-cols-3 gap-2 min-w-0">
                  {[
                    {
                      field: "lecturesCompleted",
                      label: "Lectures",
                      value: `${lecDone}/${lecTotal}`,
                      atMin: lecDone <= 0,
                      atMax: lecDone >= lecTotal,
                    },
                    {
                      field: "sectionalTests",
                      label: "Sec. Tests",
                      value: String(secCount),
                      atMin: secCount <= 0,
                      atMax: secCount >= 99999,
                    },
                    {
                      field: "dpps",
                      label: "DPPs",
                      value: String(dppCount),
                      atMin: dppCount <= 0,
                      atMax: dppCount >= 99999,
                    },
                  ].map((counter) => (
                    <div
                      key={counter.field}
                      className="flex min-w-0 flex-col items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 dark:border-white/[0.07] dark:bg-white/[0.03]"
                    >
                      <span className="text-center text-xs text-slate-500 dark:text-slate-400">
                        {counter.label}
                      </span>

                      <button
                        type="button"
                        onClick={() => setTopicModal({ mode: "edit", topic })}
                        className="text-center text-lg font-semibold tabular-nums break-all text-slate-900 dark:text-slate-100"
                      >
                        {counter.value}
                      </button>

                      <div className="grid w-full grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={counter.atMin}
                          onClick={() =>
                            runAction(() =>
                              incrementTrackerTopicCounter(
                                userId,
                                topic,
                                counter.field,
                                -1
                              )
                            )
                          }
                          aria-label={`Decrease ${counter.label}`}
                          className="flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition active:scale-95 disabled:opacity-35 dark:border-white/10 dark:bg-[#1a1e28] dark:text-slate-300"
                        >
                          <Minus size={16} />
                        </button>
                        <button
                          type="button"
                          disabled={counter.atMax}
                          onClick={() =>
                            runAction(() =>
                              incrementTrackerTopicCounter(
                                userId,
                                topic,
                                counter.field,
                                1
                              )
                            )
                          }
                          aria-label={`Increase ${counter.label}`}
                          className="flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition active:scale-95 disabled:opacity-35 dark:border-white/10 dark:bg-[#1a1e28] dark:text-slate-300"
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {topicModal && (
        <TopicFormModal
          open
          initialTopic={topicModal.mode === "edit" ? topicModal.topic : null}
          subjectName={subject.name}
          onClose={() => setTopicModal(null)}
          onSave={handleSaveTopic}
        />
      )}

      {deleteTarget && (
        <TrackerDialog
          open
          onClose={() => setDeleteTarget(null)}
          title="Delete Topic"
          footer={
            <>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = deleteTarget;
                  setDeleteTarget(null);
                  runAction(() =>
                    updateTrackerTopic(userId, target.id, { archived: true })
                  );
                }}
                className="flex-1 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Delete
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Delete{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {deleteTarget.title}
            </span>
            ? It will be removed from your active list and excluded from progress
            counts.
          </p>
        </TrackerDialog>
      )}
    </div>
  );
}

export default function SyllabusTab({ userId, refreshTrigger = 0 }) {
  const { items: subjects, loading, fromCache, hasPendingWrites, error } =
    useTrackerSubjects(userId, Boolean(userId), refreshTrigger);
  const [expandedIds, setExpandedIds] = useState({});
  const [subjectModal, setSubjectModal] = useState(null); // null | { mode: "create" } | { mode: "edit", subject }
  const [menuSubjectId, setMenuSubjectId] = useState(null);
  const [deleteSubjectTarget, setDeleteSubjectTarget] = useState(null);
  const [actionError, setActionError] = useState("");

  const runAction = async (fn) => {
    setActionError("");
    try {
      await fn();
    } catch (err) {
      setActionError(err?.message || "Action failed.");
    }
  };

  const handleSaveSubject = async (name) => {
    if (subjectModal?.mode === "edit" && subjectModal.subject) {
      await runAction(() =>
        updateTrackerSubject(userId, subjectModal.subject.id, { name })
      );
    } else {
      await runAction(() =>
        createTrackerSubject(userId, { name, order: subjects.length })
      );
    }
  };

  const handleMoveSubject = (index, direction) => {
    const swap = buildTrackerOrderSwap(subjects, index, direction);
    if (!swap) return;
    setMenuSubjectId(null);
    runAction(() =>
      swapTrackerOrder(userId, TRACKER_COLLECTIONS.subjects, swap)
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Layers className="h-3.5 w-3.5 text-indigo-500" />
            <span>Subjects ({subjects.length})</span>
          </span>
          {!loading && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">
              {hasPendingWrites ? "Syncing" : fromCache ? "Cached" : "Synced"}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSubjectModal({ mode: "create" })}
          className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Subject</span>
        </button>
      </div>

      {(error || actionError) && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {actionError || error}
        </p>
      )}

      {loading && subjects.length === 0 ? (
        <div className="h-20 animate-pulse rounded-2xl border border-slate-200/70 bg-white dark:border-white/10 dark:bg-[#161920]" />
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No subjects yet"
          description="Create your first subject to organize topics, lectures, sectional tests, and DPPs."
          actionLabel="Add Subject"
          onAction={() => setSubjectModal({ mode: "create" })}
        />
      ) : (
        <div className="space-y-2.5">
          {subjects.map((subject, idx) => {
            const isExpanded = Boolean(expandedIds[subject.id]);
            const menuOpen = menuSubjectId === subject.id;
            return (
              <section
                key={subject.id}
                className="overflow-visible rounded-2xl border border-slate-200/90 bg-white dark:border-white/10 dark:bg-[#161920]"
              >
                <div className="flex items-center justify-between gap-2 p-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({
                        ...prev,
                        [subject.id]: !prev[subject.id],
                      }))
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {subject.name}
                    </span>
                  </button>

                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setMenuSubjectId(menuOpen ? null : subject.id)
                      }
                      aria-label={`Options for ${subject.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>
                    {menuOpen && (
                      <div className="absolute right-0 top-8 z-20 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-white/10 dark:bg-[#1a1e28]">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuSubjectId(null);
                            setSubjectModal({ mode: "edit", subject });
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveSubject(idx, -1)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                          <span>Move Up</span>
                        </button>
                        <button
                          type="button"
                          disabled={idx === subjects.length - 1}
                          onClick={() => handleMoveSubject(idx, 1)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                          <span>Move Down</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuSubjectId(null);
                            setDeleteSubjectTarget(subject);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <SubjectTopicsPanel
                    userId={userId}
                    subject={subject}
                    refreshTrigger={refreshTrigger}
                    onError={setActionError}
                  />
                )}
              </section>
            );
          })}
        </div>
      )}

      {subjectModal && (
        <SubjectFormModal
          open
          initialSubject={
            subjectModal.mode === "edit" ? subjectModal.subject : null
          }
          onClose={() => setSubjectModal(null)}
          onSave={handleSaveSubject}
        />
      )}

      {deleteSubjectTarget && (
        <TrackerDialog
          open
          onClose={() => setDeleteSubjectTarget(null)}
          title="Delete Subject"
          footer={
            <>
              <button
                type="button"
                onClick={() => setDeleteSubjectTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = deleteSubjectTarget;
                  setDeleteSubjectTarget(null);
                  setExpandedIds((prev) => ({
                    ...prev,
                    [target.id]: false,
                  }));
                  runAction(() =>
                    updateTrackerSubject(userId, target.id, { archived: true })
                  );
                }}
                className="flex-1 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Delete
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Delete{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {deleteSubjectTarget.name}
            </span>
            ? All associated topics under this subject will also disappear from
            your active list and progress counts.
          </p>
        </TrackerDialog>
      )}
    </div>
  );
}
