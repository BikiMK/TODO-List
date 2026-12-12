"use client";

import {
  BarChart3,
  Calendar,
  CalendarDays,
  GraduationCap,
  LayoutDashboard,
  Plus,
} from "lucide-react";

const MOBILE_TABS = [
  { id: "today", label: "Today", icon: Calendar },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "statistics", label: "Stats", icon: BarChart3 },
  { id: "study", label: "Study", icon: GraduationCap },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
];

export default function MobileBottomNav({
  activeSection,
  onSelectSection,
  onOpenNewTask,
}) {
  const activeTabIndex = MOBILE_TABS.findIndex((t) => t.id === activeSection);

  return (
    <>
      {/* Floating Add Task Button on Mobile */}
      <button
        type="button"
        onClick={onOpenNewTask}
        aria-label="Create new task"
        className="android-fab fixed bottom-20 right-4 z-40 flex h-13 w-13 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 transition active:scale-95 hover:bg-indigo-700 md:hidden"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-[#13161d]/95 md:hidden"
      >
        <div className="relative grid grid-cols-5">
          <div
            aria-hidden="true"
            className={`android-tab-indicator pointer-events-none absolute top-0 left-0 flex w-1/5 justify-center ${
              activeTabIndex >= 0 ? "opacity-100" : "opacity-0"
            }`}
            style={{
              transform: `translate3d(${Math.max(0, activeTabIndex) * 100}%, 0, 0)`,
            }}
          >
            <span className="h-0.5 w-8 rounded-full bg-indigo-600 dark:bg-indigo-400" />
          </div>
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition ${
                  isActive
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
