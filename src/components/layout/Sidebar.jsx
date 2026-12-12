"use client";

import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  X,
} from "lucide-react";

const SECTION_ICONS = {
  dashboard: LayoutDashboard,
  today: Calendar,
  calendar: CalendarDays,
  statistics: BarChart3,
  upcoming: CalendarClock,
  all: Inbox,
  overdue: AlertCircle,
  completed: CheckCircle2,
  study: GraduationCap,
  categories: FolderKanban,
};

export default function Sidebar({
  activeSection,
  onSelectSection,
  counts = {},
  subjects = [],
  selectedSubjectFilter,
  onSelectSubjectFilter,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) {
  const navItems = [
    { id: "dashboard", label: "Dashboard" },
    { id: "today", label: "Today", count: counts.todayPending },
    { id: "calendar", label: "Calendar" },
    { id: "statistics", label: "Statistics" },
    { id: "upcoming", label: "Upcoming", count: counts.upcoming },
    { id: "all", label: "All Tasks", count: counts.pending },
    {
      id: "overdue",
      label: "Overdue",
      count: counts.overdue,
      alert: counts.overdue > 0,
    },
    { id: "completed", label: "Completed", count: counts.completed },
    { id: "study", label: "Study Goals", count: counts.studyGoalsPending },
    { id: "categories", label: "Categories", count: counts.categories },
  ];

  const handleNavClick = (id) => {
    onSelectSection(id);
    if (onSelectSubjectFilter) onSelectSubjectFilter("all");
    if (mobileOpen && onCloseMobile) onCloseMobile();
  };

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white dark:bg-[#13161d]">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-slate-200/80 px-3.5 dark:border-white/10">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm">
            F
          </div>
          {(!collapsed || isMobile) && (
            <div className="truncate">
              <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                FocusFlow
              </span>
              <span className="block text-[10px] font-medium text-slate-400">
                Tasks &amp; Study Planner
              </span>
            </div>
          )}
        </div>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200 md:inline-flex"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Primary navigation */}
      <nav
        aria-label="Primary workspace navigation"
        className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3"
      >
        {navItems.map((item) => {
          const Icon = SECTION_ICONS[item.id] || Inbox;
          const isActive =
            activeSection === item.id && selectedSubjectFilter === "all";
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`group flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-sm font-medium transition ${
                isActive
                  ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-100"
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? "text-indigo-600 dark:text-indigo-400"
                      : item.alert
                        ? "text-rose-500"
                        : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300"
                  }`}
                />
                {(!collapsed || isMobile) && (
                  <span className="truncate">{item.label}</span>
                )}
              </span>
              {(!collapsed || isMobile) &&
                typeof item.count === "number" &&
                item.count > 0 && (
                  <span
                    className={`ml-2 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      item.alert
                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                        : isActive
                          ? "bg-indigo-600/15 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200"
                          : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
            </button>
          );
        })}

        {/* Subject shortcuts */}
        {(!collapsed || isMobile) && subjects.length > 0 && (
          <div className="pt-4">
            <div className="mb-1.5 flex items-center justify-between px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Subjects</span>
              <BookOpen className="h-3 w-3" />
            </div>
            <div className="space-y-0.5">
              {subjects.map((subject) => {
                const isSelected =
                  activeSection === "study" &&
                  selectedSubjectFilter === subject.id;
                return (
                  <button
                    key={subject.id}
                    type="button"
                    onClick={() => {
                      onSelectSection("study");
                      if (onSelectSubjectFilter) {
                        onSelectSubjectFilter(subject.id);
                      }
                      if (mobileOpen && onCloseMobile) onCloseMobile();
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      isSelected
                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                        : "text-slate-600 hover:bg-slate-100/80 dark:text-slate-400 dark:hover:bg-white/[0.06]"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: subject.color || "#3b82f6" }}
                    />
                    <span className="truncate">{subject.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200/80 transition-all duration-200 dark:border-white/10 md:block ${
          collapsed ? "w-[68px]" : "w-64"
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      <div
        className={`fixed inset-0 z-50 flex md:hidden ${
          mobileOpen
            ? "pointer-events-auto visible transition-[visibility] duration-0 delay-0"
            : "pointer-events-none invisible transition-[visibility] duration-0 delay-200"
        }`}
        role="dialog"
        aria-modal={mobileOpen ? "true" : undefined}
        aria-hidden={!mobileOpen}
      >
        <div
          className={`android-drawer-backdrop fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] ${
            mobileOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={onCloseMobile}
        />
        <div
          className={`android-drawer-panel relative z-10 w-72 max-w-[82vw] border-r border-slate-200 shadow-2xl dark:border-white/10 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {sidebarContent(true)}
        </div>
      </div>
    </>
  );
}
