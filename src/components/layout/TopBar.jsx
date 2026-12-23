"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Clock,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Plus,
  Search,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useIsAndroid } from "@/hooks/useIsAndroid";
import SyncIndicator from "@/components/ui/SyncIndicator";
import { COMMON_TIMEZONES } from "@/utils/date";

export default function TopBar({
  sectionTitle,
  searchQuery,
  onSearchChange,
  onOpenNewTask,
  onOpenMobileMenu,
  user,
  onLogout,
  isOnline,
  hasPendingWrites,
  fromCache,
  syncState,
  syncDetail,
  timezone,
  onChangeTimezone,
}) {
  const { theme, setTheme, resolvedTheme, cycleTheme } = useTheme();
  const isAndroid = useIsAndroid();
  const [menuState, setMenuState] = useState("closed"); // "closed" | "open" | "closing"
  const menuRef = useRef(null);
  const closeTimerRef = useRef(null);

  const profileOpen = menuState === "open";
  const profileVisible = menuState !== "closed";

  const closeMenu = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!isAndroid || reducedMotion) {
      setMenuState("closed");
      return;
    }

    setMenuState((prev) => {
      if (prev === "closed") return "closed";
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null;
        setMenuState("closed");
      }, 170);
      return "closing";
    });
  }, [isAndroid]);

  const toggleMenu = useCallback(() => {
    if (menuState === "open") {
      closeMenu();
    } else {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setMenuState("open");
    }
  }, [menuState, closeMenu]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!profileVisible) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        closeMenu();
      }
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") closeMenu();
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [profileVisible, closeMenu]);

  const initials = (user?.displayName || user?.email || "F")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      {isAndroid && profileVisible && (
        <div
          aria-hidden="true"
          onClick={closeMenu}
          className={`fixed inset-0 z-20 bg-slate-950/25 backdrop-blur-[1px] dark:bg-black/45 ${
            menuState === "closing"
              ? "android-profile-backdrop-out"
              : "android-profile-backdrop-in"
          }`}
        />
      )}

      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/90 px-3 backdrop-blur-md dark:border-white/10 dark:bg-[#13161d]/90 sm:px-5">
      {/* Left: mobile menu + current view title */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 sm:text-base">
          {sectionTitle}
        </h1>
      </div>

      {/* Center: search bar */}
      <div className="hidden max-w-md flex-1 items-center sm:flex">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tasks, subtasks, notes..."
            aria-label="Search tasks"
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-9 pr-8 text-xs text-slate-800 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-indigo-400 dark:focus:bg-[#181c25]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right: sync status, theme, add task, profile menu */}
      <div className="flex items-center gap-1.5 sm:gap-2.5">
        <SyncIndicator
          syncState={syncState}
          syncDetail={syncDetail}
          isOnline={isOnline}
          hasPendingWrites={hasPendingWrites}
          fromCache={fromCache}
          compact={false}
        />

        <button
          type="button"
          onClick={cycleTheme}
          aria-label="Toggle light or dark theme"
          title={`Current theme: ${resolvedTheme} (click to switch)`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 text-slate-600 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
        >
          {resolvedTheme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenNewTask}
          className="hidden items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700 sm:inline-flex"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Task</span>
        </button>

        {/* User profile dropdown */}
        <div className="relative z-40" ref={menuRef}>
          <button
            type="button"
            onClick={toggleMenu}
            aria-label="Open user profile menu"
            aria-expanded={profileOpen}
            className={`flex h-9 items-center gap-2 rounded-xl border border-slate-200/80 p-1 pr-2 transition hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/10 ${
              isAndroid ? "android-profile-trigger" : ""
            }`}
          >
            {user?.photoURL ? (
              <Image
                src={user.photoURL}
                alt={user.displayName || "Profile"}
                width={28}
                height={28}
                referrerPolicy="no-referrer"
                className="h-7 w-7 rounded-lg object-cover"
              />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-semibold text-white">
                {initials}
              </div>
            )}
            <span className="hidden max-w-[110px] truncate text-xs font-medium text-slate-700 dark:text-slate-200 lg:inline">
              {user?.displayName?.split(" ")[0] || "Account"}
            </span>
          </button>

          {profileVisible && (
            <div
              className={`absolute right-0 mt-2 w-72 origin-top-right rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-white/10 dark:bg-[#181c25] ${
                isAndroid
                  ? menuState === "closing"
                    ? "android-profile-menu-out"
                    : "android-profile-menu-in"
                  : ""
              }`}
            >
              {/* User info */}
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3 dark:border-white/10">
                {user?.photoURL ? (
                  <Image
                    src={user.photoURL}
                    alt={user.displayName || "Profile"}
                    width={40}
                    height={40}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white">
                    {initials}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {user?.displayName || "FocusFlow User"}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {user?.email || "Signed in"}
                  </p>
                </div>
              </div>

              {/* Theme mode selector */}
              <div className="mt-3">
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Appearance
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/[0.05]">
                  {[
                    { id: "light", label: "Light", icon: Sun },
                    { id: "dark", label: "Dark", icon: Moon },
                    { id: "system", label: "System", icon: Monitor },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTheme(opt.id);
                          if (isAndroid) closeMenu();
                        }}
                        className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition ${
                          active
                            ? "bg-white text-slate-900 shadow-sm dark:bg-[#232834] dark:text-slate-100"
                            : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timezone selector */}
              <div className="mt-3">
                <label
                  htmlFor="timezone-select"
                  className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  <Clock className="h-3 w-3" />
                  <span>Timezone</span>
                </label>
                <select
                  id="timezone-select"
                  value={timezone}
                  onChange={(e) => {
                    onChangeTimezone(e.target.value);
                    if (isAndroid) closeMenu();
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sign out */}
              <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onLogout();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
    </>
  );
}
