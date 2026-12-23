"use client";

import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Calendar,
  CalendarDays,
  GraduationCap,
  LayoutDashboard,
  Plus,
} from "lucide-react";
import { useIsAndroid } from "@/hooks/useIsAndroid";

const MOBILE_TABS = [
  { id: "today", label: "Today", icon: Calendar },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "statistics", label: "Stats", icon: BarChart3 },
  { id: "study", label: "Study", icon: GraduationCap },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
];

const NON_TEXT_INPUT_TYPES = new Set([
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "file",
  "range",
  "color",
]);

function isEditableElement(el) {
  if (!el || typeof el.tagName !== "string") return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName.toUpperCase();
  if (tag === "TEXTAREA") return true;
  if (tag === "INPUT") {
    const type = (el.type || "text").toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return false;
}

export default function MobileBottomNav({
  activeSection,
  onSelectSection,
  onOpenNewTask,
  todayPendingCount = 0,
}) {
  const isAndroid = useIsAndroid();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const baselineHeightRef = useRef(0);
  const activeTabIndex = MOBILE_TABS.findIndex((t) => t.id === activeSection);

  useEffect(() => {
    if (!isAndroid || typeof window === "undefined") return;

    const getViewportHeight = () =>
      window.visualViewport ? window.visualViewport.height : window.innerHeight;

    baselineHeightRef.current = Math.max(
      getViewportHeight(),
      window.innerHeight
    );

    const evaluateKeyboardState = () => {
      const editableFocused = isEditableElement(document.activeElement);
      const currentHeight = getViewportHeight();

      if (!editableFocused) {
        baselineHeightRef.current = Math.max(
          baselineHeightRef.current,
          currentHeight,
          window.innerHeight
        );
        setKeyboardOpen(false);
        return;
      }

      const shrunkFromBaseline =
        baselineHeightRef.current - currentHeight > 120;
      const shrunkVisualViewport = window.visualViewport
        ? window.innerHeight - window.visualViewport.height > 120
        : false;
      setKeyboardOpen(shrunkFromBaseline || shrunkVisualViewport);
    };

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", evaluateKeyboardState);
    }
    window.addEventListener("resize", evaluateKeyboardState);
    document.addEventListener("focusin", evaluateKeyboardState);
    document.addEventListener("focusout", evaluateKeyboardState);

    return () => {
      if (vv) {
        vv.removeEventListener("resize", evaluateKeyboardState);
      }
      window.removeEventListener("resize", evaluateKeyboardState);
      document.removeEventListener("focusin", evaluateKeyboardState);
      document.removeEventListener("focusout", evaluateKeyboardState);
    };
  }, [isAndroid]);

  const hiddenForKeyboard = isAndroid && keyboardOpen;

  return (
    <>
      {/* Floating Add Task Button on Mobile */}
      <button
        type="button"
        onClick={onOpenNewTask}
        aria-label="Create new task"
        aria-hidden={hiddenForKeyboard}
        tabIndex={hiddenForKeyboard ? -1 : 0}
        className={`android-fab fixed right-4 z-40 flex h-13 w-13 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-700 active:scale-95 md:hidden ${
          isAndroid ? "android-fab-safe" : "bottom-20"
        } ${
          hiddenForKeyboard
            ? "pointer-events-none translate-y-6 opacity-0"
            : "translate-y-0 opacity-100"
        }`}
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        aria-hidden={hiddenForKeyboard}
        className={`pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md transition duration-150 dark:border-white/10 dark:bg-[#13161d]/95 md:hidden ${
          hiddenForKeyboard
            ? "pointer-events-none translate-y-full opacity-0"
            : "translate-y-0 opacity-100"
        }`}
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
                aria-label={
                  tab.id === "today" && todayPendingCount > 0
                    ? `Today (${todayPendingCount} pending)`
                    : undefined
                }
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition ${
                  isActive
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <span className="relative inline-flex">
                  <Icon className="h-5 w-5" />
                  {tab.id === "today" && todayPendingCount > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[9px] font-bold leading-none text-white dark:bg-indigo-500">
                      {todayPendingCount > 99 ? "99+" : todayPendingCount}
                    </span>
                  )}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
