"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AlertCircle, RefreshCw, WifiOff, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTasks } from "@/hooks/useTasks";
import { useCategories } from "@/hooks/useCategories";
import { useSubjects } from "@/hooks/useSubjects";
import { useStudyGoals } from "@/hooks/useStudyGoals";
import { useIsAndroid } from "@/hooks/useIsAndroid";
import { useCurrentDateKey } from "@/hooks/useCurrentDateKey";
import { useOverdueTasks } from "@/hooks/useOverdueTasks";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import MobileBottomNav from "./MobileBottomNav";
import DashboardView from "@/components/dashboard/DashboardView";
import TaskListView from "@/components/tasks/TaskListView";
import CategoriesView from "@/components/tasks/CategoriesView";
import StudyPlannerView from "@/components/study/StudyPlannerView";
import TaskModal from "@/components/tasks/TaskModal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import InstallPromptBanner from "@/components/ui/InstallPromptBanner";
import { classifyTaskSchedule, getDateKeyInTimezone } from "@/utils/date";
import { isAndroidDevice } from "@/utils/platform";

const SECTION_META = {
  dashboard: { title: "Dashboard" },
  today: {
    title: "Today",
    subtitle: "Tasks scheduled for today based on your configured timezone.",
  },
  calendar: {
    title: "Calendar",
    subtitle: "Plan upcoming work and inspect historical task completion by date.",
  },
  statistics: {
    title: "Statistics",
    subtitle: "Daily, weekly, monthly, and yearly productivity analytics.",
  },
  upcoming: {
    title: "Upcoming",
    subtitle: "Pending tasks scheduled for tomorrow and beyond.",
  },
  all: {
    title: "All Tasks",
    subtitle: "Every academic and personal task in one unified view.",
  },
  overdue: {
    title: "Overdue",
    subtitle: "Incomplete tasks whose deadlines have passed.",
  },
  completed: {
    title: "Completed",
    subtitle: "Archive of finished tasks across your workspace.",
  },
  study: { title: "Study Goals" },
  studyTracker: {
    title: "Study Tracker",
    subtitle: "Track customizable exam subjects, topics, and books.",
  },
  categories: { title: "Categories" },
};

function SectionLoadingSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {[1, 2, 3].map((n) => (
        <div
          key={n}
          className="h-20 animate-pulse rounded-2xl border border-slate-200/70 bg-white/80 dark:border-white/[0.06] dark:bg-[#161920]"
        />
      ))}
    </div>
  );
}

const CalendarView = dynamic(
  () => import("@/components/calendar/CalendarView"),
  {
    ssr: false,
    loading: () => <SectionLoadingSkeleton />,
  }
);

const StatisticsView = dynamic(
  () => import("@/components/statistics/StatisticsView"),
  {
    ssr: false,
    loading: () => <SectionLoadingSkeleton />,
  }
);

const StudyTrackerView = dynamic(
  () => import("@/components/tracker/StudyTrackerView"),
  {
    ssr: false,
    loading: () => <SectionLoadingSkeleton />,
  }
);

function ConnectionWarningCard({
  error,
  isOnline,
  onRetry,
  onCreateLocalTask,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-500/30 bg-white px-6 py-12 text-center shadow-xs dark:border-amber-500/25 dark:bg-[#161920]">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
        {isOnline ? (
          <AlertCircle className="h-5 w-5" />
        ) : (
          <WifiOff className="h-5 w-5" />
        )}
      </div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        {isOnline
          ? "Unable to connect to Cloud Firestore"
          : "You are offline and no cached data is available"}
      </h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {error
          ? error
          : isOnline
            ? "Firestore did not respond within 5 seconds. Verify that Cloud Firestore (the '(default)' database) has been created in Firebase Console -> Build -> Firestore Database, and if the console shows net::ERR_BLOCKED_BY_CLIENT for firestore.googleapis.com, disable ad blockers or privacy shields for this site."
            : "Reconnect to the internet to fetch your tasks from Cloud Firestore, or create a task locally to sync later."}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry Connection</span>
        </button>
        {onCreateLocalTask && (
          <button
            type="button"
            onClick={onCreateLocalTask}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
          >
            <span>Add Local Task</span>
          </button>
        )}
      </div>
    </div>
  );
}

export default function FocusFlowApp() {
  const router = useRouter();
  const { user, loading: authLoading, timezone, isOnline, logout, setTimezone } =
    useAuth();

  const [activeSection, setActiveSection] = useState("today");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState("all");

  // Task Modal state
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [modalDefaults, setModalDefaults] = useState({
    dueDate: null,
    subjectId: null,
    categoryId: null,
  });

  // Delete confirmation state (tasks, categories, subjects, goals)
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [recentlyAddedTaskId, setRecentlyAddedTaskId] = useState(null);
  const [exitingTaskId, setExitingTaskId] = useState(null);
  const newTaskTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (newTaskTimerRef.current) {
        clearTimeout(newTaskTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  const userId = user?.uid || null;
  const isAndroid = useIsAndroid();

  const handleSelectSection = useCallback(
    (nextSection) => {
      setActiveSection(nextSection);
      if (isAndroid && typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    },
    [isAndroid]
  );
  const liveTodayKey = useCurrentDateKey(timezone);
  const [pullRefreshNonce, setPullRefreshNonce] = useState(0);
  const tasksHook = useTasks(userId, setActionError, timezone);
  const overdueHook = useOverdueTasks(
    userId,
    liveTodayKey,
    isAndroid,
    pullRefreshNonce
  );
  const categoriesHook = useCategories(userId, setActionError);
  const subjectsHook = useSubjects(userId, setActionError);
  const studyGoalsHook = useStudyGoals(userId, setActionError);

  // Merge indexed overdue incomplete tasks for Android without duplicating tasksHook items
  const activeWorkspaceTasks = useMemo(() => {
    if (!isAndroid || overdueHook.overdueTasks.length === 0) {
      return tasksHook.tasks;
    }
    const mergedMap = new Map();
    for (const task of overdueHook.overdueTasks) {
      mergedMap.set(task.id, task);
    }
    for (const task of tasksHook.tasks) {
      mergedMap.set(task.id, task);
    }
    return Array.from(mergedMap.values());
  }, [isAndroid, tasksHook.tasks, overdueHook.overdueTasks]);

  const hasPendingWrites =
    tasksHook.hasPendingWrites ||
    categoriesHook.hasPendingWrites ||
    subjectsHook.hasPendingWrites ||
    studyGoalsHook.hasPendingWrites;

  const fromCache =
    tasksHook.fromCache ||
    categoriesHook.fromCache ||
    subjectsHook.fromCache ||
    studyGoalsHook.fromCache;

  const anyLoading =
    tasksHook.loading ||
    categoriesHook.loading ||
    subjectsHook.loading ||
    studyGoalsHook.loading;

  const allServerConfirmed =
    tasksHook.hasServerSnapshot &&
    categoriesHook.hasServerSnapshot &&
    subjectsHook.hasServerSnapshot &&
    studyGoalsHook.hasServerSnapshot &&
    !fromCache;

  const listenerError =
    tasksHook.error ||
    categoriesHook.error ||
    subjectsHook.error ||
    studyGoalsHook.error;

  const anyTimedOut =
    (tasksHook.timedOut && !tasksHook.hasServerSnapshot) ||
    (categoriesHook.timedOut && !categoriesHook.hasServerSnapshot) ||
    (subjectsHook.timedOut && !subjectsHook.hasServerSnapshot) ||
    (studyGoalsHook.timedOut && !studyGoalsHook.hasServerSnapshot);

  const { syncState, syncDetail } = useMemo(() => {
    if (!isOnline) {
      return {
        syncState: "offline",
        syncDetail: hasPendingWrites
          ? "Offline: local changes are saved on this device and will sync when reconnected."
          : "You are offline. Showing local cached data.",
      };
    }
    if (listenerError) {
      return {
        syncState: "error",
        syncDetail: listenerError,
      };
    }
    if (anyTimedOut) {
      return {
        syncState: "error",
        syncDetail:
          "Firestore connection timed out. Check your internet connection or whether firestore.googleapis.com is blocked by a browser extension.",
      };
    }
    if (hasPendingWrites) {
      return {
        syncState: "syncing",
        syncDetail: "Synchronizing pending local changes to Cloud Firestore...",
      };
    }
    if (anyLoading) {
      return {
        syncState: "connecting",
        syncDetail: "Connecting to Cloud Firestore...",
      };
    }
    if (fromCache || !allServerConfirmed) {
      return {
        syncState: "cached",
        syncDetail:
          "Showing local persistent cache while verifying server updates.",
      };
    }
    return {
      syncState: "synced",
      syncDetail: "All changes are synced with Cloud Firestore.",
    };
  }, [
    isOnline,
    hasPendingWrites,
    listenerError,
    anyTimedOut,
    anyLoading,
    fromCache,
    allServerConfirmed,
  ]);

  const { retry: retryTasks } = tasksHook;
  const { retry: retryCategories } = categoriesHook;
  const { retry: retrySubjects } = subjectsHook;
  const { retry: retryStudyGoals } = studyGoalsHook;

  const retryAllConnections = useCallback(() => {
    setActionError("");
    retryTasks();
    retryCategories();
    retrySubjects();
    retryStudyGoals();
  }, [retryTasks, retryCategories, retrySubjects, retryStudyGoals]);

  const handlePullRefresh = useCallback(async () => {
    retryAllConnections();
    setPullRefreshNonce((prev) => prev + 1);
    await new Promise((resolve) => setTimeout(resolve, 450));
  }, [retryAllConnections]);

  const { pullDistance, isRefreshing, threshold: pullRefreshThreshold } =
    usePullToRefresh({
      enabled: isAndroid && Boolean(user),
      disabled: mobileMenuOpen || taskModalOpen || Boolean(confirmTarget),
      onRefresh: handlePullRefresh,
    });

  const counts = useMemo(() => {
    let todayPending = 0;
    let upcoming = 0;
    let overdue = 0;
    let pending = 0;
    let completed = 0;

    for (const task of activeWorkspaceTasks) {
      const { isToday, isUpcoming, isOverdue } = classifyTaskSchedule(
        task,
        timezone,
        liveTodayKey
      );
      if (task.completed) {
        completed += 1;
      } else {
        pending += 1;
        if (isToday) todayPending += 1;
      }
      if (isUpcoming) upcoming += 1;
      if (isOverdue) overdue += 1;
    }

    const todaysGoals = studyGoalsHook.studyGoals.filter(
      (g) => g.dateKey === liveTodayKey
    );

    return {
      todayPending: isAndroid ? todayPending + overdue : todayPending,
      upcoming,
      overdue,
      pending,
      completed,
      studyGoalsPending: todaysGoals.length,
      categories: categoriesHook.categories.length,
    };
  }, [
    activeWorkspaceTasks,
    studyGoalsHook.studyGoals,
    categoriesHook.categories.length,
    timezone,
    liveTodayKey,
    isAndroid,
  ]);

  const openNewTaskModal = ({
    dueDate = null,
    subjectId = null,
    categoryId = null,
  } = {}) => {
    setEditingTask(null);
    const defaultDate =
      dueDate !== null
        ? dueDate
        : activeSection === "today"
          ? getDateKeyInTimezone(new Date(), timezone)
          : null;
    setModalDefaults({
      dueDate: defaultDate,
      subjectId,
      categoryId,
    });
    setTaskModalOpen(true);
  };

  const openEditTaskModal = (task) => {
    setEditingTask(task);
    setTaskModalOpen(true);
  };

  const { editTask } = tasksHook;
  const handleRescheduleTask = useCallback(
    async (task, nextDueDate) => {
      if (!task?.id) return;
      setActionError("");
      await editTask(
        task.id,
        {
          title: task.title,
          description: task.description || "",
          priority: task.priority || "medium",
          categoryId: task.categoryId || null,
          subjectId: task.subjectId || null,
          dueDate: nextDueDate || null,
          subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
        },
        task
      );
    },
    [editTask]
  );

  const handleSaveTask = async (data) => {
    setActionError("");
    if (editingTask) {
      await tasksHook.editTask(editingTask.id, data, editingTask);
    } else {
      const created = await tasksHook.addTask(data);
      if (created?.id && isAndroidDevice()) {
        setRecentlyAddedTaskId(created.id);
        if (newTaskTimerRef.current) clearTimeout(newTaskTimerRef.current);
        newTaskTimerRef.current = setTimeout(() => {
          setRecentlyAddedTaskId(null);
        }, 360);
      }
    }
  };

  const handleArchiveConfirmTarget = async () => {
    if (!confirmTarget || confirmTarget.type !== "task") return;
    setDeleting(true);
    setActionError("");
    try {
      await tasksHook.archiveTask(confirmTarget.item.id);
      setConfirmTarget(null);
    } catch (err) {
      setActionError(err?.message || "Failed to archive task.");
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    setActionError("");
    try {
      if (confirmTarget.type === "task") {
        const targetId = confirmTarget.item.id;
        const shouldAnimateExit =
          isAndroidDevice() &&
          typeof window !== "undefined" &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (shouldAnimateExit) {
          setConfirmTarget(null);
          setDeleting(false);
          setExitingTaskId(targetId);
          await new Promise((resolve) => setTimeout(resolve, 160));
          await tasksHook.removeTask(targetId);
          setExitingTaskId(null);
          return;
        }
        await tasksHook.removeTask(targetId);
      } else if (confirmTarget.type === "category") {
        await categoriesHook.removeCategory(confirmTarget.item.id);
      } else if (confirmTarget.type === "subject") {
        await subjectsHook.removeSubject(confirmTarget.item.id);
        if (selectedSubjectFilter === confirmTarget.item.id) {
          setSelectedSubjectFilter("all");
        }
      } else if (confirmTarget.type === "goal") {
        await studyGoalsHook.removeStudyGoal(confirmTarget.item.id);
      }
      setConfirmTarget(null);
    } catch (err) {
      setActionError(err?.message || "Failed to delete item.");
    } finally {
      setDeleting(false);
      setExitingTaskId(null);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="android-app-shell flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f8fafc] dark:bg-[#0f1115]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Loading FocusFlow...
        </p>
      </div>
    );
  }

  const currentMeta = SECTION_META[activeSection] || SECTION_META.today;

  return (
    <>
      <div
        className={`android-app-shell flex bg-[#f8fafc] text-slate-900 dark:bg-[#0f1115] dark:text-slate-100 ${
          isAndroid ? "android-shell-viewport" : "min-h-screen"
        }`}
      >
        <Sidebar
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          counts={counts}
          subjects={subjectsHook.subjects}
          selectedSubjectFilter={selectedSubjectFilter}
          onSelectSubjectFilter={setSelectedSubjectFilter}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((p) => !p)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <TopBar
            sectionTitle={currentMeta.title}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenNewTask={() => openNewTaskModal()}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            user={user}
            onLogout={logout}
            isOnline={isOnline}
            hasPendingWrites={hasPendingWrites}
            fromCache={fromCache}
            syncState={syncState}
            syncDetail={syncDetail}
            timezone={timezone}
            onChangeTimezone={setTimezone}
          />

          <main className={`min-h-0 flex-1 ${isAndroid ? "android-main-scroll" : ""}`}>
            {isAndroid && (pullDistance > 0 || isRefreshing) && (
              <div
                aria-live="polite"
                data-testid="android-ptr-indicator"
                className="pointer-events-none fixed inset-x-0 top-16 z-30 flex justify-center transition-opacity duration-150 ease-out"
                style={{
                  opacity: isRefreshing
                    ? 1
                    : Math.min(1, pullDistance / Math.max(24, pullRefreshThreshold * 0.7)),
                  transform: `translate3d(0, ${
                    isRefreshing ? 8 : Math.min(36, Math.round(pullDistance * 0.45))
                  }px, 0)`,
                }}
              >
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 shadow-md backdrop-blur-sm dark:border-white/10 dark:bg-[#1a1829]/95">
                  <RefreshCw
                    className={`h-4 w-4 text-indigo-600 dark:text-indigo-400 ${
                      isRefreshing ? "animate-spin" : ""
                    }`}
                    style={
                      isRefreshing
                        ? undefined
                        : {
                            transform: `rotate(${Math.min(180, Math.round((pullDistance / pullRefreshThreshold) * 180))}deg)`,
                          }
                    }
                  />
                  <span className="sr-only">
                    {isRefreshing ? "Refreshing" : "Pull to refresh"}
                  </span>
                </div>
              </div>
            )}
            <div
              className={`mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 ${
                isAndroid ? "android-auth-enter" : "pb-24 md:pb-8"
              }`}
            >
          <InstallPromptBanner />

          {(listenerError || (anyTimedOut && isOnline) || actionError) && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  {actionError ||
                    listenerError ||
                    "Firestore connection timed out. Verify the '(default)' Cloud Firestore database is created in Firebase Console and check if firestore.googleapis.com is blocked by an ad blocker or privacy extension."}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {(listenerError || anyTimedOut) && (
                  <button
                    type="button"
                    onClick={retryAllConnections}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-700"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                )}
                {actionError && (
                  <button
                    type="button"
                    onClick={() => setActionError("")}
                    aria-label="Dismiss error"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {hasPendingWrites && (!isOnline || anyTimedOut) && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-800 dark:text-amber-200">
              <span>
                Local changes are saved on this device and waiting for Cloud
                Firestore sync.
              </span>
            </div>
          )}

          <div key={activeSection} className="android-nav-transition">
          {activeSection === "dashboard" ? (
            tasksHook.loading && tasksHook.tasks.length === 0 ? (
              <SectionLoadingSkeleton />
            ) : (tasksHook.error ||
                (tasksHook.timedOut && !tasksHook.hasServerSnapshot)) &&
              tasksHook.tasks.length === 0 ? (
              <ConnectionWarningCard
                error={tasksHook.error}
                isOnline={isOnline}
                onRetry={retryAllConnections}
                onCreateLocalTask={() =>
                  openNewTaskModal({
                    dueDate: getDateKeyInTimezone(new Date(), timezone),
                  })
                }
              />
            ) : (
              <DashboardView
                tasks={activeWorkspaceTasks}
                categories={categoriesHook.categories}
                subjects={subjectsHook.subjects}
                studyGoals={studyGoalsHook.studyGoals}
                timezone={timezone}
                recentlyAddedTaskId={recentlyAddedTaskId}
                exitingTaskId={exitingTaskId}
                onToggleComplete={tasksHook.toggleComplete}
                onToggleSubtask={tasksHook.toggleSubtask}
                onEditTask={openEditTaskModal}
                onDeleteTask={(task) =>
                  setConfirmTarget({ type: "task", item: task })
                }
                onOpenNewTask={() =>
                  openNewTaskModal({
                    dueDate: getDateKeyInTimezone(new Date(), timezone),
                  })
                }
                onNavigateSection={handleSelectSection}
              />
            )
          ) : activeSection === "calendar" ? (
            <CalendarView
              userId={userId}
              liveTasks={tasksHook.allNonDeletedTasks}
              categories={categoriesHook.categories}
              subjects={subjectsHook.subjects}
              timezone={timezone}
              refreshTrigger={pullRefreshNonce}
              onToggleComplete={tasksHook.toggleComplete}
              onEditTask={openEditTaskModal}
              onArchiveTask={tasksHook.archiveTask}
              onUnarchiveTask={tasksHook.unarchiveTask}
              onDeleteTask={(task) =>
                setConfirmTarget({ type: "task", item: task })
              }
              onOpenNewTaskForDate={(dateKey) =>
                openNewTaskModal({ dueDate: dateKey })
              }
            />
          ) : activeSection === "statistics" ? (
            <StatisticsView
              userId={userId}
              liveTasks={tasksHook.allNonDeletedTasks}
              categories={categoriesHook.categories}
              subjects={subjectsHook.subjects}
              timezone={timezone}
              refreshTrigger={pullRefreshNonce}
            />
          ) : activeSection === "studyTracker" && isAndroid ? (
            <StudyTrackerView
              userId={userId}
              refreshTrigger={pullRefreshNonce}
            />
          ) : activeSection === "study" ? (
            subjectsHook.loading &&
            studyGoalsHook.loading &&
            subjectsHook.subjects.length === 0 &&
            studyGoalsHook.studyGoals.length === 0 ? (
              <SectionLoadingSkeleton />
            ) : (subjectsHook.error ||
                (subjectsHook.timedOut && !subjectsHook.hasServerSnapshot)) &&
              (studyGoalsHook.error ||
                (studyGoalsHook.timedOut && !studyGoalsHook.hasServerSnapshot)) &&
              subjectsHook.subjects.length === 0 &&
              studyGoalsHook.studyGoals.length === 0 ? (
              <ConnectionWarningCard
                error={subjectsHook.error || studyGoalsHook.error}
                isOnline={isOnline}
                onRetry={retryAllConnections}
              />
            ) : (
              <StudyPlannerView
                tasks={tasksHook.tasks}
                subjects={subjectsHook.subjects}
                categories={categoriesHook.categories}
                studyGoals={studyGoalsHook.studyGoals}
                selectedSubjectFilter={selectedSubjectFilter}
                onSelectSubjectFilter={setSelectedSubjectFilter}
                timezone={timezone}
                recentlyAddedTaskId={recentlyAddedTaskId}
                exitingTaskId={exitingTaskId}
                onAddSubject={subjectsHook.addSubject}
                onEditSubject={subjectsHook.editSubject}
                onDeleteSubject={(subject) =>
                  setConfirmTarget({ type: "subject", item: subject })
                }
                onAddStudyGoal={studyGoalsHook.addStudyGoal}
                onEditStudyGoal={studyGoalsHook.editStudyGoal}
                onDeleteStudyGoal={(goal) =>
                  setConfirmTarget({ type: "goal", item: goal })
                }
                onToggleComplete={tasksHook.toggleComplete}
                onToggleSubtask={tasksHook.toggleSubtask}
                onEditTask={openEditTaskModal}
                onDeleteTask={(task) =>
                  setConfirmTarget({ type: "task", item: task })
                }
                onOpenNewStudyTask={(subjectId) =>
                  openNewTaskModal({ subjectId })
                }
              />
            )
          ) : activeSection === "categories" ? (
            categoriesHook.loading && categoriesHook.categories.length === 0 ? (
              <SectionLoadingSkeleton />
            ) : (categoriesHook.error ||
                (categoriesHook.timedOut &&
                  !categoriesHook.hasServerSnapshot)) &&
              categoriesHook.categories.length === 0 ? (
              <ConnectionWarningCard
                error={categoriesHook.error}
                isOnline={isOnline}
                onRetry={retryAllConnections}
              />
            ) : (
              <CategoriesView
                categories={categoriesHook.categories}
                tasks={tasksHook.tasks}
                subjects={subjectsHook.subjects}
                timezone={timezone}
                recentlyAddedTaskId={recentlyAddedTaskId}
                exitingTaskId={exitingTaskId}
                onAddCategory={categoriesHook.addCategory}
                onEditCategory={categoriesHook.editCategory}
                onDeleteCategory={(cat) =>
                  setConfirmTarget({ type: "category", item: cat })
                }
                onToggleComplete={tasksHook.toggleComplete}
                onToggleSubtask={tasksHook.toggleSubtask}
                onEditTask={openEditTaskModal}
                onDeleteTask={(task) =>
                  setConfirmTarget({ type: "task", item: task })
                }
                onOpenNewTaskForCategory={(categoryId) =>
                  openNewTaskModal({ categoryId })
                }
              />
            )
          ) : tasksHook.loading && tasksHook.tasks.length === 0 ? (
            <SectionLoadingSkeleton />
          ) : (tasksHook.error ||
              (tasksHook.timedOut && !tasksHook.hasServerSnapshot)) &&
            tasksHook.tasks.length === 0 ? (
            <ConnectionWarningCard
              error={tasksHook.error}
              isOnline={isOnline}
              onRetry={retryAllConnections}
              onCreateLocalTask={() => openNewTaskModal()}
            />
          ) : (
            <TaskListView
              sectionId={activeSection}
              userId={userId}
              isAndroid={isAndroid}
              todayKey={liveTodayKey}
              title={currentMeta.title}
              subtitle={currentMeta.subtitle}
              tasks={activeWorkspaceTasks}
              categories={categoriesHook.categories}
              subjects={subjectsHook.subjects}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              timezone={timezone}
              recentlyAddedTaskId={recentlyAddedTaskId}
              exitingTaskId={exitingTaskId}
              onToggleComplete={tasksHook.toggleComplete}
              onToggleSubtask={tasksHook.toggleSubtask}
              onEditTask={openEditTaskModal}
              onRescheduleTask={handleRescheduleTask}
              onDeleteTask={(task) =>
                setConfirmTarget({ type: "task", item: task })
              }
              onOpenNewTask={() => openNewTaskModal()}
            />
          )}
            </div>
            </div>
          </main>
        </div>
      </div>

      <MobileBottomNav
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        onOpenNewTask={() => openNewTaskModal()}
        todayPendingCount={isAndroid ? counts.todayPending : 0}
      />

      <TaskModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        onSave={handleSaveTask}
        initialTask={editingTask}
        defaultDueDate={modalDefaults.dueDate}
        defaultSubjectId={modalDefaults.subjectId}
        defaultCategoryId={modalDefaults.categoryId}
        categories={categoriesHook.categories}
        subjects={subjectsHook.subjects}
        timezone={timezone}
      />

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleConfirmDelete}
        onSecondaryAction={
          confirmTarget?.type === "task" && !confirmTarget?.item?.archivedAt
            ? handleArchiveConfirmTarget
            : null
        }
        secondaryLabel={
          confirmTarget?.type === "task" && !confirmTarget?.item?.archivedAt
            ? "Archive (Keep History)"
            : ""
        }
        loading={deleting}
        confirmLabel={
          confirmTarget?.type === "task" ? "Delete Permanently" : "Delete"
        }
        title={
          confirmTarget?.type === "task"
            ? "Delete Task"
            : confirmTarget?.type === "category"
              ? "Delete Category"
              : confirmTarget?.type === "subject"
                ? "Delete Subject"
                : "Delete Study Goal"
        }
        message={
          confirmTarget
            ? confirmTarget.type === "task"
              ? `Choose whether to delete "${
                  confirmTarget.item.title || confirmTarget.item.name
                }" permanently, or archive it to preserve historical Calendar and Statistics records. Permanent deletion cannot be undone.`
              : `Are you sure you want to delete "${
                  confirmTarget.item.title || confirmTarget.item.name
                }"? This action cannot be undone.`
            : ""
        }
      />
    </>
  );
}
