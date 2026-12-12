"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTasks } from "@/hooks/useTasks";
import { useCategories } from "@/hooks/useCategories";
import { useSubjects } from "@/hooks/useSubjects";
import { useStudyGoals } from "@/hooks/useStudyGoals";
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

const SECTION_META = {
  dashboard: { title: "Dashboard" },
  today: {
    title: "Today",
    subtitle: "Tasks scheduled for today based on your configured timezone.",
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
  categories: { title: "Categories" },
};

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

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  const userId = user?.uid || null;
  const tasksHook = useTasks(userId);
  const categoriesHook = useCategories(userId);
  const subjectsHook = useSubjects(userId);
  const studyGoalsHook = useStudyGoals(userId);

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

  const listenerError =
    tasksHook.error ||
    categoriesHook.error ||
    subjectsHook.error ||
    studyGoalsHook.error;

  const counts = useMemo(() => {
    let todayPending = 0;
    let upcoming = 0;
    let overdue = 0;
    let pending = 0;
    let completed = 0;

    for (const task of tasksHook.tasks) {
      const { isToday, isUpcoming, isOverdue } = classifyTaskSchedule(
        task,
        timezone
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

    const todayKey = getDateKeyInTimezone(new Date(), timezone);
    const todaysGoals = studyGoalsHook.studyGoals.filter(
      (g) => g.dateKey === todayKey
    );

    return {
      todayPending,
      upcoming,
      overdue,
      pending,
      completed,
      studyGoalsPending: todaysGoals.length,
      categories: categoriesHook.categories.length,
    };
  }, [
    tasksHook.tasks,
    studyGoalsHook.studyGoals,
    categoriesHook.categories.length,
    timezone,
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

  const handleSaveTask = async (data) => {
    setActionError("");
    if (editingTask) {
      await tasksHook.editTask(editingTask.id, data);
    } else {
      await tasksHook.addTask(data);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    setActionError("");
    try {
      if (confirmTarget.type === "task") {
        await tasksHook.removeTask(confirmTarget.item.id);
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
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f8fafc] dark:bg-[#0f1115]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Loading FocusFlow...
        </p>
      </div>
    );
  }

  const currentMeta = SECTION_META[activeSection] || SECTION_META.today;

  return (
    <div className="flex min-h-screen bg-[#f8fafc] text-slate-900 dark:bg-[#0f1115] dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        counts={counts}
        subjects={subjectsHook.subjects}
        selectedSubjectFilter={selectedSubjectFilter}
        onSelectSubjectFilter={setSelectedSubjectFilter}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((p) => !p)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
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
          timezone={timezone}
          onChangeTimezone={setTimezone}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 pb-24 sm:px-6 md:pb-8">
          <InstallPromptBanner />

          {(listenerError || actionError) && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError || listenerError}</span>
              </div>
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
          )}

          {tasksHook.loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-20 animate-pulse rounded-2xl border border-slate-200/70 bg-white/80 dark:border-white/[0.06] dark:bg-[#161920]"
                />
              ))}
            </div>
          ) : activeSection === "dashboard" ? (
            <DashboardView
              tasks={tasksHook.tasks}
              categories={categoriesHook.categories}
              subjects={subjectsHook.subjects}
              studyGoals={studyGoalsHook.studyGoals}
              timezone={timezone}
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
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === "study" ? (
            <StudyPlannerView
              tasks={tasksHook.tasks}
              subjects={subjectsHook.subjects}
              categories={categoriesHook.categories}
              studyGoals={studyGoalsHook.studyGoals}
              selectedSubjectFilter={selectedSubjectFilter}
              onSelectSubjectFilter={setSelectedSubjectFilter}
              timezone={timezone}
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
          ) : activeSection === "categories" ? (
            <CategoriesView
              categories={categoriesHook.categories}
              tasks={tasksHook.tasks}
              subjects={subjectsHook.subjects}
              timezone={timezone}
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
          ) : (
            <TaskListView
              sectionId={activeSection}
              title={currentMeta.title}
              subtitle={currentMeta.subtitle}
              tasks={tasksHook.tasks}
              categories={categoriesHook.categories}
              subjects={subjectsHook.subjects}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              timezone={timezone}
              onToggleComplete={tasksHook.toggleComplete}
              onToggleSubtask={tasksHook.toggleSubtask}
              onEditTask={openEditTaskModal}
              onDeleteTask={(task) =>
                setConfirmTarget({ type: "task", item: task })
              }
              onOpenNewTask={() => openNewTaskModal()}
            />
          )}
        </main>
      </div>

      <MobileBottomNav
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenNewTask={() => openNewTaskModal()}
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
        loading={deleting}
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
            ? `Are you sure you want to delete "${
                confirmTarget.item.title || confirmTarget.item.name
              }"? This action cannot be undone.`
            : ""
        }
      />
    </div>
  );
}
