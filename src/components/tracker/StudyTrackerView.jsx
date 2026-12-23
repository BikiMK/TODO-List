"use client";

import { useState } from "react";
import { BookMarked, Layers } from "lucide-react";
import SyllabusTab from "./SyllabusTab";
import MyBooksTab from "./MyBooksTab";

export default function StudyTrackerView({ userId, refreshTrigger = 0 }) {
  const [activeTab, setActiveTab] = useState("syllabus"); // "syllabus" | "books"

  return (
    <div className="space-y-3.5">
      {/* Compact Two-Tab Switcher: Syllabus | My Books */}
      <div
        role="tablist"
        aria-label="Study Tracker tabs"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 dark:border-white/10 dark:bg-[#161920]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "syllabus"}
          onClick={() => setActiveTab("syllabus")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
            activeTab === "syllabus"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/[0.04]"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Syllabus</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "books"}
          onClick={() => setActiveTab("books")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
            activeTab === "books"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/[0.04]"
          }`}
        >
          <BookMarked className="h-3.5 w-3.5" />
          <span>My Books</span>
        </button>
      </div>

      {activeTab === "syllabus" ? (
        <SyllabusTab userId={userId} refreshTrigger={refreshTrigger} />
      ) : (
        <MyBooksTab userId={userId} refreshTrigger={refreshTrigger} />
      )}
    </div>
  );
}
