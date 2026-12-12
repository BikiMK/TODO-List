"use client";

import {
  Calendar,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Plus,
} from "lucide-react";

const MOBILE_TABS = [
  { id: "today", label: "Today", icon: Calendar },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "study", label: "Study", icon: GraduationCap },
  { id: "all", label: "All Tasks", icon: Inbox },
];

export default function MobileBottomNav({
  activeSection,
  onSelectSection,
  onOpenNewTask,
}) {
  return (
    <>
      {/* Floating Add Task Button on Mobile */}
      <button
        type="button"
        onClick={onOpenNewTask}
        aria-label="Create new task"
        className="fixed bottom-20 right-4 z-40 flex h-13 w-13 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 transition active:scale-95 hover:bg-indigo-700 md:hidden"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-[#13161d]/95 md:hidden"
      >
        <div className="grid grid-cols-4">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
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
