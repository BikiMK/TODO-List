"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertCircle,
  BellOff,
  Check,
  Clock,
  ExternalLink,
  Hourglass,
  ListTodo,
  LogOut,
  Minus,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Settings,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTasks } from "@/hooks/useTasks";
import {
  classifyTaskSchedule,
  formatDueDateLabel,
  getDateKeyInTimezone,
} from "@/utils/date";
import { sortTasks } from "@/utils/stats";
import { playAlarmChime, unlockTimerAudio } from "@/utils/desktopSound";
import {
  CountdownTimerPanel,
  StopwatchPanel,
  formatCompactTitlebarDuration,
} from "./DesktopTimerTools";

const PRIORITY_META = {
  high: {
    label: "High",
    short: "H",
    dot: "bg-rose-400",
    pill: "text-rose-300 bg-rose-500/15 border-rose-500/30",
  },
  medium: {
    label: "Medium",
    short: "M",
    dot: "bg-amber-400",
    pill: "text-amber-300 bg-amber-500/15 border-amber-500/30",
  },
  low: {
    label: "Low",
    short: "L",
    dot: "bg-emerald-400",
    pill: "text-emerald-300 bg-emerald-500/15 border-emerald-500/30",
  },
};

const NEXT_PRIORITY = {
  medium: "high",
  high: "low",
  low: "medium",
};

const SYNC_BADGE = {
  synced: {
    label: "Synced",
    dot: "bg-emerald-400",
    text: "text-emerald-300",
  },
  syncing: {
    label: "Syncing",
    dot: "bg-violet-400 animate-pulse",
    text: "text-violet-300",
  },
  connecting: {
    label: "Connecting",
    dot: "bg-slate-400 animate-pulse",
    text: "text-slate-300",
  },
  cached: {
    label: "Cached",
    dot: "bg-slate-400",
    text: "text-slate-300",
  },
  offline: {
    label: "Offline",
    dot: "bg-amber-400",
    text: "text-amber-300",
  },
  error: {
    label: "Error",
    dot: "bg-rose-400",
    text: "text-rose-300",
  },
};

function getFullAppDefaultUrl() {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (projectId && !projectId.includes("your_")) {
    return `https://${projectId}.web.app`;
  }
  return "http://localhost:3000";
}

function subscribeNoop() {
  return () => {};
}

function getDesktopBridgeSnapshot() {
  if (typeof window === "undefined") return null;
  return window.focusflowDesktop || null;
}

function getDesktopBridgeServerSnapshot() {
  return null;
}

export default function DesktopWidget() {
  const {
    user,
    loading: authLoading,
    authError,
    isConfigured,
    timezone,
    isOnline,
    signInWithGoogle,
    signInWithGoogleIdToken,
    logout,
    clearAuthError,
  } = useAuth();

  const [actionError, setActionError] = useState("");
  const userId = user?.uid || null;
  const tasksHook = useTasks(userId, setActionError);

  // Desktop IPC bridge state (SSR-safe via useSyncExternalStore)
  const desktopBridge = useSyncExternalStore(
    subscribeNoop,
    getDesktopBridgeSnapshot,
    getDesktopBridgeServerSnapshot
  );
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [adaptiveTransparency, setAdaptiveTransparency] = useState(true);
  const [inactiveOpacity, setInactiveOpacity] = useState(0.55);
  const [launchOnStartup, setLaunchOnStartup] = useState(false);
  const [oauthInfo, setOauthInfo] = useState({
    checked: false,
    hasClientId: false,
    redirectUri: "http://localhost:45892/oauth/callback",
  });
  const [clientIdInput, setClientIdInput] = useState("");
  const [showOAuthSetup, setShowOAuthSetup] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  // Widget UI state
  const [viewMode, setViewMode] = useState("today"); // "today" | "pending"
  const [quickTitle, setQuickTitle] = useState("");
  const [quickPriority, setQuickPriority] = useState("medium");
  const [addingTask, setAddingTask] = useState(false);
  const addSubmitRef = useRef(false);

  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editPriority, setEditPriority] = useState("medium");
  const [editDueDate, setEditDueDate] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef(null);

  // Electron-only Stopwatch & Countdown Timer state (mirrored from main process)
  const isElectronDesktop = Boolean(desktopBridge?.isDesktop);
  const [timerState, setTimerState] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!desktopBridge) return;

    let active = true;
    desktopBridge
      .getWindowState()
      .then((state) => {
        if (!active || !state) return;
        if (typeof state.alwaysOnTop === "boolean") {
          setAlwaysOnTop(state.alwaysOnTop);
        }
        if (typeof state.adaptiveTransparency === "boolean") {
          setAdaptiveTransparency(state.adaptiveTransparency);
        }
        if (typeof state.inactiveOpacity === "number") {
          setInactiveOpacity(state.inactiveOpacity);
        }
        setLaunchOnStartup(Boolean(state.launchOnStartup));
      })
      .catch(() => {});

    desktopBridge
      .getOAuthConfig()
      .then((info) => {
        if (!active || !info) return;
        const envClientId = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID || "";
        setOauthInfo({
          checked: true,
          hasClientId: Boolean(
            info.hasClientId || (envClientId && !envClientId.includes("your_"))
          ),
          redirectUri:
            info.redirectUri || "http://localhost:45892/oauth/callback",
        });
      })
      .catch(() => {});

    const unsubscribe = desktopBridge.onWindowStateChange((nextState) => {
      if (!nextState) return;
      if (typeof nextState.alwaysOnTop === "boolean") {
        setAlwaysOnTop(nextState.alwaysOnTop);
      }
      if (typeof nextState.adaptiveTransparency === "boolean") {
        setAdaptiveTransparency(nextState.adaptiveTransparency);
      }
      if (typeof nextState.inactiveOpacity === "number") {
        setInactiveOpacity(nextState.inactiveOpacity);
      }
      if (typeof nextState.launchOnStartup === "boolean") {
        setLaunchOnStartup(nextState.launchOnStartup);
      }
    });

    if (typeof desktopBridge.getTimerState === "function") {
      desktopBridge
        .getTimerState()
        .then((snapshot) => {
          if (active && snapshot) {
            setTimerState(snapshot);
            setNowMs(Date.now());
          }
        })
        .catch(() => {});
    }

    const unsubscribeTimers =
      typeof desktopBridge.onTimerStateChange === "function"
        ? desktopBridge.onTimerStateChange((snapshot) => {
            if (snapshot) {
              setTimerState(snapshot);
              setNowMs(Date.now());
            }
          })
        : null;

    return () => {
      active = false;
      if (typeof unsubscribe === "function") unsubscribe();
      if (typeof unsubscribeTimers === "function") unsubscribeTimers();
    };
  }, [desktopBridge]);

  const anyTimingRunning = Boolean(
    isElectronDesktop &&
      (timerState?.stopwatch?.running || timerState?.timer?.running)
  );

  useEffect(() => {
    if (!anyTimingRunning) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 200);
    return () => clearInterval(id);
  }, [anyTimingRunning]);

  const alarmActive = Boolean(isElectronDesktop && timerState?.timer?.alarmActive);
  const alarmMuted = Boolean(timerState?.timer?.muted);
  const completedEventId = timerState?.timer?.completedEventId || 0;

  useEffect(() => {
    if (!alarmActive || alarmMuted) return;
    const initial = setTimeout(() => {
      playAlarmChime();
    }, 0);
    const repeat = setInterval(() => {
      playAlarmChime();
    }, 2400);
    return () => {
      clearTimeout(initial);
      clearInterval(repeat);
    };
  }, [alarmActive, alarmMuted, completedEventId]);

  const activeTab = isElectronDesktop
    ? timerState?.activeTab || "tasks"
    : "tasks";

  const stopwatchElapsedMs = useMemo(() => {
    const sw = timerState?.stopwatch;
    if (!sw) return 0;
    const base = Math.max(0, Number(sw.accumulatedMs) || 0);
    if (sw.running && typeof sw.startedAtMs === "number") {
      return base + Math.max(0, nowMs - sw.startedAtMs);
    }
    return base;
  }, [timerState, nowMs]);

  const timerRemainingMs = useMemo(() => {
    const tm = timerState?.timer;
    if (!tm) return 25 * 60 * 1000;
    if (tm.running && typeof tm.deadlineMs === "number") {
      return Math.max(0, tm.deadlineMs - nowMs);
    }
    return Math.max(0, Number(tm.remainingMs) || 0);
  }, [timerState, nowMs]);

  const handleSelectTab = useCallback(
    async (tab) => {
      if (!isElectronDesktop || !desktopBridge?.setTimerTab) return;
      const next = await desktopBridge.setTimerTab(tab);
      if (next) setTimerState(next);
    },
    [isElectronDesktop, desktopBridge]
  );

  const handleStopwatchStart = useCallback(async () => {
    if (!desktopBridge?.stopwatchStart) return;
    const next = await desktopBridge.stopwatchStart();
    if (next) {
      setTimerState(next);
      setNowMs(Date.now());
    }
  }, [desktopBridge]);

  const handleStopwatchPause = useCallback(async () => {
    if (!desktopBridge?.stopwatchPause) return;
    const next = await desktopBridge.stopwatchPause();
    if (next) {
      setTimerState(next);
      setNowMs(Date.now());
    }
  }, [desktopBridge]);

  const handleStopwatchReset = useCallback(async () => {
    if (!desktopBridge?.stopwatchReset) return;
    const next = await desktopBridge.stopwatchReset();
    if (next) {
      setTimerState(next);
      setNowMs(Date.now());
    }
  }, [desktopBridge]);

  const handleStopwatchLap = useCallback(async () => {
    if (!desktopBridge?.stopwatchLap) return;
    const next = await desktopBridge.stopwatchLap();
    if (next) setTimerState(next);
  }, [desktopBridge]);

  const handleStopwatchClearLaps = useCallback(async () => {
    if (!desktopBridge?.stopwatchClearLaps) return;
    const next = await desktopBridge.stopwatchClearLaps();
    if (next) setTimerState(next);
  }, [desktopBridge]);

  const handleTimerSetDuration = useCallback(
    async (ms) => {
      if (!desktopBridge?.timerSetDuration) return;
      unlockTimerAudio();
      const next = await desktopBridge.timerSetDuration(ms);
      if (next) {
        setTimerState(next);
        setNowMs(Date.now());
      }
    },
    [desktopBridge]
  );

  const handleTimerStart = useCallback(
    async (optionalDurationMs) => {
      if (!desktopBridge?.timerStart) return;
      unlockTimerAudio();
      const next = await desktopBridge.timerStart(optionalDurationMs);
      if (next) {
        setTimerState(next);
        setNowMs(Date.now());
      }
    },
    [desktopBridge]
  );

  const handleTimerPause = useCallback(async () => {
    if (!desktopBridge?.timerPause) return;
    const next = await desktopBridge.timerPause();
    if (next) {
      setTimerState(next);
      setNowMs(Date.now());
    }
  }, [desktopBridge]);

  const handleTimerReset = useCallback(async () => {
    if (!desktopBridge?.timerReset) return;
    const next = await desktopBridge.timerReset();
    if (next) {
      setTimerState(next);
      setNowMs(Date.now());
    }
  }, [desktopBridge]);

  const handleTimerAddTime = useCallback(
    async (deltaMs) => {
      if (!desktopBridge?.timerAddTime) return;
      const next = await desktopBridge.timerAddTime(deltaMs);
      if (next) {
        setTimerState(next);
        setNowMs(Date.now());
      }
    },
    [desktopBridge]
  );

  const handleTimerDismissAlarm = useCallback(async () => {
    if (!desktopBridge?.timerDismissAlarm) return;
    const next = await desktopBridge.timerDismissAlarm();
    if (next) setTimerState(next);
  }, [desktopBridge]);

  const handleTimerToggleMute = useCallback(
    async (muted) => {
      if (!desktopBridge?.timerSetMuted) return;
      unlockTimerAudio();
      const next = await desktopBridge.timerSetMuted(muted);
      if (next) setTimerState(next);
    },
    [desktopBridge]
  );

  useEffect(() => {
    const handleOutside = (event) => {
      if (
        settingsRef.current &&
        !settingsRef.current.contains(event.target)
      ) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const syncStatus = useMemo(() => {
    if (!user) return "offline";
    if (!isOnline) return "offline";
    if (tasksHook.error || (tasksHook.timedOut && !tasksHook.hasServerSnapshot)) {
      return "error";
    }
    if (tasksHook.hasPendingWrites) return "syncing";
    if (tasksHook.loading) return "connecting";
    if (tasksHook.fromCache || !tasksHook.hasServerSnapshot) return "cached";
    return "synced";
  }, [
    user,
    isOnline,
    tasksHook.error,
    tasksHook.timedOut,
    tasksHook.hasServerSnapshot,
    tasksHook.hasPendingWrites,
    tasksHook.loading,
    tasksHook.fromCache,
  ]);

  const {
    visibleTasks,
    todayTotal,
    todayCompleted,
    pendingCount,
    overdueCount,
  } = useMemo(() => {
    const todayAndOverdue = [];
    const allPending = [];
    let tTotal = 0;
    let tCompleted = 0;
    let pCount = 0;
    let oCount = 0;

    for (const task of tasksHook.tasks) {
      const { isToday, isOverdue } = classifyTaskSchedule(task, timezone);
      if (isToday) {
        tTotal += 1;
        if (task.completed) tCompleted += 1;
      }
      if (!task.completed) {
        pCount += 1;
        allPending.push(task);
      }
      if (isOverdue) {
        oCount += 1;
      }
      if (isToday || isOverdue) {
        todayAndOverdue.push(task);
      }
    }

    const list =
      viewMode === "pending"
        ? sortTasks(allPending, "dueDate", timezone)
        : sortTasks(todayAndOverdue, "dueDate", timezone);

    return {
      visibleTasks: list,
      todayTotal: tTotal,
      todayCompleted: tCompleted,
      pendingCount: pCount,
      overdueCount: oCount,
    };
  }, [tasksHook.tasks, timezone, viewMode]);

  const dailyPct =
    todayTotal > 0 ? Math.round((todayCompleted / todayTotal) * 100) : 0;

  const handleTogglePin = async () => {
    if (!desktopBridge) return;
    const next = !alwaysOnTop;
    setAlwaysOnTop(next);
    await desktopBridge.setAlwaysOnTop(next);
  };

  const handleToggleAdaptiveTransparency = async () => {
    if (!desktopBridge) return;
    const next = !adaptiveTransparency;
    setAdaptiveTransparency(next);
    await desktopBridge.setAdaptiveTransparency(next);
  };

  const handleInactiveOpacityChange = async (nextOpacity) => {
    const clamped = Math.min(1, Math.max(0.3, nextOpacity));
    setInactiveOpacity(clamped);
    if (!desktopBridge) return;
    await desktopBridge.setInactiveOpacity(clamped);
  };

  const handleToggleStartup = async () => {
    if (!desktopBridge) return;
    const next = !launchOnStartup;
    setLaunchOnStartup(next);
    await desktopBridge.setLaunchOnStartup(next);
  };

  const handleOpenFullApp = async () => {
    const url = getFullAppDefaultUrl();
    if (desktopBridge) {
      await desktopBridge.openExternalApp(url);
    } else if (typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleDesktopSignIn = async () => {
    clearAuthError();
    setActionError("");
    if (!desktopBridge) {
      setSigningIn(true);
      try {
        await signInWithGoogle();
      } finally {
        setSigningIn(false);
      }
      return;
    }

    if (!oauthInfo.hasClientId) {
      setShowOAuthSetup(true);
      return;
    }

    setSigningIn(true);
    try {
      const envClientId = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID || "";
      const res = await desktopBridge.startGoogleSignIn(envClientId);
      if (res?.idToken) {
        await signInWithGoogleIdToken(res.idToken);
      } else if (res?.error) {
        setActionError(res.error);
      }
    } catch (err) {
      setActionError(err?.message || "Desktop Google sign-in failed.");
    } finally {
      setSigningIn(false);
    }
  };

  const handleSaveClientId = async (e) => {
    e.preventDefault();
    if (!desktopBridge) return;
    const trimmed = clientIdInput.trim();
    if (!trimmed) {
      setActionError("Enter a valid Google OAuth Client ID.");
      return;
    }
    setActionError("");
    const res = await desktopBridge.saveOAuthClientId(trimmed);
    if (res?.hasClientId) {
      setOauthInfo((prev) => ({ ...prev, hasClientId: true }));
      setShowOAuthSetup(false);
      setClientIdInput("");
    } else {
      setActionError(res?.error || "Failed to save OAuth Client ID.");
    }
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (addSubmitRef.current || addingTask) return;
    const trimmed = quickTitle.trim();
    if (!trimmed) return;

    addSubmitRef.current = true;
    setAddingTask(true);
    setActionError("");
    try {
      const todayKey = getDateKeyInTimezone(new Date(), timezone);
      await tasksHook.addTask({
        title: trimmed,
        priority: quickPriority,
        dueDate: viewMode === "today" ? todayKey : null,
        description: "",
        subtasks: [],
      });
      setQuickTitle("");
    } catch (err) {
      setActionError(err?.message || "Failed to add task.");
    } finally {
      addSubmitRef.current = false;
      setAddingTask(false);
    }
  };

  const startEditing = (task) => {
    setConfirmDeleteId(null);
    setEditingTaskId(task.id);
    setEditTitle(task.title || "");
    setEditPriority(task.priority || "medium");
    setEditDueDate(task.dueDate || "");
  };

  const handleSaveEdit = async (task) => {
    const trimmed = editTitle.trim();
    if (!trimmed) {
      setActionError("Task title cannot be empty.");
      return;
    }
    setSavingEdit(true);
    setActionError("");
    try {
      await tasksHook.editTask(task.id, {
        title: trimmed,
        description: task.description || "",
        categoryId: task.categoryId || null,
        subjectId: task.subjectId || null,
        priority: editPriority,
        dueDate: editDueDate || null,
        subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
      });
      setEditingTaskId(null);
    } catch (err) {
      setActionError(err?.message || "Failed to update task.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (taskId) => {
    setActionError("");
    try {
      await tasksHook.removeTask(taskId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err?.message || "Failed to delete task.");
    }
  };

  const handleRetrySync = useCallback(() => {
    setActionError("");
    tasksHook.retry();
  }, [tasksHook]);

  const badge = SYNC_BADGE[syncStatus] || SYNC_BADGE.connecting;

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#0c0e14] text-slate-100 select-none">
      {/* Compact draggable custom title bar */}
      <header
        className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#11141d] px-2.5"
        style={{ WebkitAppRegion: "drag" }}
      >
        <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,0.6)]" />
          <span className="truncate text-xs font-semibold tracking-tight text-slate-100">
            FocusFlow
          </span>
          {user && (
            <span
              title={
                tasksHook.error ||
                (syncStatus === "error"
                  ? "Firestore unreachable"
                  : `Sync status: ${badge.label}`)
              }
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium"
              style={{ WebkitAppRegion: "no-drag" }}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
              <span className={`${badge.text} hidden min-[290px]:inline`}>
                {badge.label}
              </span>
            </span>
          )}

          {isElectronDesktop && activeTab === "tasks" && (
            <div
              className="flex min-w-0 items-center gap-1"
              style={{ WebkitAppRegion: "no-drag" }}
            >
              {alarmActive ? (
                <div className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200">
                  <button
                    type="button"
                    onClick={() => handleSelectTab("timer")}
                    title="Open Timer tab"
                    className="inline-flex items-center gap-1"
                  >
                    <Hourglass className="h-2.5 w-2.5 animate-pulse" />
                    <span>Done</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTimerDismissAlarm}
                    title="Dismiss alarm"
                    aria-label="Dismiss timer alarm"
                    className="rounded hover:bg-rose-500/30"
                  >
                    <BellOff className="h-2.5 w-2.5" />
                  </button>
                </div>
              ) : (
                timerState?.timer?.running && (
                  <button
                    type="button"
                    onClick={() => handleSelectTab("timer")}
                    title="Active countdown timer (click to view)"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-500/35 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-violet-200 tabular-nums hover:bg-violet-500/25"
                  >
                    <Hourglass className="h-2.5 w-2.5 text-violet-300" />
                    <span>
                      {formatCompactTitlebarDuration(timerRemainingMs, true)}
                    </span>
                  </button>
                )
              )}

              {timerState?.stopwatch?.running && (
                <button
                  type="button"
                  onClick={() => handleSelectTab("stopwatch")}
                  title="Active stopwatch (click to view)"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-200 tabular-nums hover:bg-sky-500/25"
                >
                  <Timer className="h-2.5 w-2.5 text-sky-300" />
                  <span>
                    {formatCompactTitlebarDuration(stopwatchElapsedMs, false)}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        <div
          className="flex items-center gap-0.5"
          style={{ WebkitAppRegion: "no-drag" }}
        >
          {desktopBridge && (
            <>
              <button
                type="button"
                onClick={handleTogglePin}
                title={alwaysOnTop ? "Unpin window" : "Pin always on top"}
                aria-label={alwaysOnTop ? "Unpin window" : "Pin always on top"}
                className={`flex h-6 w-6 items-center justify-center rounded-md transition ${
                  alwaysOnTop
                    ? "bg-violet-500/20 text-violet-300"
                    : "text-slate-400 hover:bg-white/10 hover:text-slate-200"
                }`}
              >
                {alwaysOnTop ? (
                  <Pin className="h-3.5 w-3.5" />
                ) : (
                  <PinOff className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => desktopBridge.minimizeWindow()}
                title="Minimize"
                aria-label="Minimize window"
                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-white/10 hover:text-slate-200"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => desktopBridge.closeToTray()}
                title="Minimize to system tray"
                aria-label="Close to tray"
                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Electron-exclusive compact 3-tab navigation */}
      {isElectronDesktop && (
        <nav
          aria-label="Widget sections"
          className="grid shrink-0 grid-cols-3 border-b border-white/[0.08] bg-[#0f121a] px-1.5 py-1 gap-1"
        >
          <button
            type="button"
            onClick={() => handleSelectTab("tasks")}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1 text-[11px] font-medium transition ${
              activeTab === "tasks"
                ? "bg-violet-600/25 text-violet-200 ring-1 ring-violet-500/40"
                : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
            }`}
          >
            <ListTodo className="h-3 w-3" />
            <span>Tasks</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab("stopwatch")}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1 text-[11px] font-medium transition ${
              activeTab === "stopwatch"
                ? "bg-violet-600/25 text-violet-200 ring-1 ring-violet-500/40"
                : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
            }`}
          >
            <Timer className="h-3 w-3" />
            <span>Stopwatch</span>
            {timerState?.stopwatch?.running && activeTab !== "stopwatch" && (
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse" />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab("timer")}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1 text-[11px] font-medium transition ${
              activeTab === "timer"
                ? "bg-violet-600/25 text-violet-200 ring-1 ring-violet-500/40"
                : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
            }`}
          >
            <Hourglass className="h-3 w-3" />
            <span>Timer</span>
            {(timerState?.timer?.running || alarmActive) &&
              activeTab !== "timer" && (
                <span
                  className={`h-1.5 w-1.5 rounded-full animate-pulse ${
                    alarmActive ? "bg-rose-400" : "bg-violet-400"
                  }`}
                />
              )}
          </button>
        </nav>
      )}

      {/* Body */}
      {isElectronDesktop && activeTab === "stopwatch" ? (
        <StopwatchPanel
          stopwatch={timerState?.stopwatch}
          elapsedMs={stopwatchElapsedMs}
          onStart={handleStopwatchStart}
          onPause={handleStopwatchPause}
          onReset={handleStopwatchReset}
          onLap={handleStopwatchLap}
          onClearLaps={handleStopwatchClearLaps}
        />
      ) : isElectronDesktop && activeTab === "timer" ? (
        <CountdownTimerPanel
          timer={timerState?.timer}
          remainingMs={timerRemainingMs}
          onSetDuration={handleTimerSetDuration}
          onStart={handleTimerStart}
          onPause={handleTimerPause}
          onReset={handleTimerReset}
          onAddTime={handleTimerAddTime}
          onDismissAlarm={handleTimerDismissAlarm}
          onToggleMute={handleTimerToggleMute}
        />
      ) : authLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        </div>
      ) : !user ? (
        <div className="flex flex-1 flex-col justify-between overflow-y-auto p-3.5">
          <div className="space-y-3">
            <div className="rounded-xl border border-white/10 bg-[#131620] p-3.5">
              <p className="text-xs font-semibold text-slate-100">
                Sign in to FocusFlow
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Sync today&apos;s tasks and overdue items in real time with your
                web and Android app.
              </p>

              {!isConfigured && (
                <p className="mt-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                  Firebase environment variables are missing. Configure{" "}
                  <code>.env.local</code> and rebuild.
                </p>
              )}

              {(authError || actionError) && (
                <p className="mt-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-[11px] leading-relaxed text-rose-300">
                  {actionError || authError}
                </p>
              )}

              <button
                type="button"
                onClick={handleDesktopSignIn}
                disabled={!isConfigured || signingIn}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                <span>
                  {signingIn
                    ? "Waiting for browser..."
                    : "Continue with Google"}
                </span>
              </button>

              {desktopBridge && oauthInfo.checked && (
                <button
                  type="button"
                  onClick={() => setShowOAuthSetup((p) => !p)}
                  className="mt-2 w-full text-center text-[11px] text-slate-400 hover:text-violet-300"
                >
                  {showOAuthSetup
                    ? "Hide Desktop OAuth setup"
                    : oauthInfo.hasClientId
                      ? "Configure Google OAuth Client ID"
                      : "Set up Desktop Google OAuth"}
                </button>
              )}
            </div>

            {desktopBridge && showOAuthSetup && (
              <form
                onSubmit={handleSaveClientId}
                className="space-y-2 rounded-xl border border-violet-500/25 bg-[#131620] p-3 text-[11px]"
              >
                <p className="font-semibold text-violet-300">
                  Desktop Google OAuth Setup
                </p>
                <p className="leading-relaxed text-slate-400">
                  1. Copy your Web Client ID from Firebase Console →
                  Authentication → Sign-in method → Google → Web SDK
                  configuration.
                </p>
                <p className="leading-relaxed text-slate-400">
                  2. In Google Cloud Console → Credentials, add redirect URI:{" "}
                  <code className="break-all rounded bg-black/40 px-1 py-0.5 text-[10px] text-slate-200">
                    {oauthInfo.redirectUri}
                  </code>
                </p>
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => setClientIdInput(e.target.value)}
                  placeholder="Paste Google OAuth Client ID..."
                  className="w-full rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 hover:bg-white/15"
                >
                  Save Client ID Securely
                </button>
              </form>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenFullApp}
            className="mt-3 flex items-center justify-center gap-1.5 rounded-lg border border-white/10 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-white/5"
          >
            <ExternalLink className="h-3 w-3" />
            <span>Open Full FocusFlow</span>
          </button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Compact progress + filter + quick actions */}
          <div className="shrink-0 space-y-2 border-b border-white/[0.07] bg-[#10131b] px-2.5 py-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 text-slate-300">
                <span className="font-medium tabular-nums">
                  {todayCompleted}/{todayTotal} today
                </span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-400 tabular-nums">
                  {pendingCount} pending
                </span>
                {overdueCount > 0 && (
                  <span className="rounded bg-rose-500/15 px-1.5 py-0.2 text-[10px] font-medium text-rose-300 tabular-nums">
                    {overdueCount} overdue
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1" ref={settingsRef}>
                <button
                  type="button"
                  onClick={handleOpenFullApp}
                  title="Open full FocusFlow app"
                  aria-label="Open full FocusFlow app"
                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-slate-200"
                >
                  <ExternalLink className="h-3 w-3" />
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen((prev) => !prev)}
                    title="Widget settings"
                    aria-label="Widget settings"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-slate-200"
                  >
                    <Settings className="h-3 w-3" />
                  </button>

                  {settingsOpen && (
                    <div className="absolute right-0 z-30 mt-1 w-56 rounded-xl border border-white/15 bg-[#171b26] p-2 text-[11px] shadow-xl">
                      <p className="truncate px-1.5 pb-1.5 text-[10px] text-slate-400">
                        {user.email || user.displayName}
                      </p>
                      {desktopBridge && (
                        <>
                          <button
                            type="button"
                            onClick={handleTogglePin}
                            className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-slate-200 hover:bg-white/10"
                          >
                            <span>Always on top</span>
                            <span
                              className={`h-2 w-2 rounded-full ${
                                alwaysOnTop ? "bg-violet-400" : "bg-slate-600"
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={handleToggleAdaptiveTransparency}
                            className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-slate-200 hover:bg-white/10"
                          >
                            <span>Adaptive transparency</span>
                            <span
                              className={`h-2 w-2 rounded-full ${
                                adaptiveTransparency
                                  ? "bg-violet-400"
                                  : "bg-slate-600"
                              }`}
                            />
                          </button>
                          <div className="my-1 rounded-lg bg-white/[0.04] px-2 py-1.5">
                            <div className="flex items-center justify-between text-[10px] text-slate-300">
                              <span>Inactive opacity</span>
                              <span className="font-semibold tabular-nums text-violet-300">
                                {Math.round(inactiveOpacity * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={30}
                              max={100}
                              step={1}
                              disabled={!adaptiveTransparency}
                              value={Math.round(inactiveOpacity * 100)}
                              onChange={(e) =>
                                handleInactiveOpacityChange(
                                  Number(e.target.value) / 100
                                )
                              }
                              aria-label="Inactive opacity"
                              className="mt-1.5 h-1.5 w-full cursor-pointer accent-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleToggleStartup}
                            className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-slate-200 hover:bg-white/10"
                          >
                            <span>Start with Windows</span>
                            <span
                              className={`h-2 w-2 rounded-full ${
                                launchOnStartup
                                  ? "bg-violet-400"
                                  : "bg-slate-600"
                              }`}
                            />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          handleRetrySync();
                        }}
                        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-slate-200 hover:bg-white/10"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Retry Sync</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          logout();
                        }}
                        className="mt-0.5 flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-rose-300 hover:bg-rose-500/15"
                      >
                        <LogOut className="h-3 w-3" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Thin daily progress bar */}
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full bg-violet-500 transition-all duration-200"
                style={{ width: `${dailyPct}%` }}
              />
            </div>

            {/* View mode toggle + Quick Add */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode("today")}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                  viewMode === "today"
                    ? "bg-violet-500/20 text-violet-200 ring-1 ring-violet-500/35"
                    : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                }`}
              >
                Today &amp; Overdue
              </button>
              <button
                type="button"
                onClick={() => setViewMode("pending")}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                  viewMode === "pending"
                    ? "bg-violet-500/20 text-violet-200 ring-1 ring-violet-500/35"
                    : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                }`}
              >
                All Pending
              </button>
            </div>

            <form onSubmit={handleQuickAdd} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setQuickPriority((prev) => NEXT_PRIORITY[prev] || "medium")
                }
                title={`Priority: ${PRIORITY_META[quickPriority].label} (click to cycle)`}
                aria-label={`Priority ${PRIORITY_META[quickPriority].label}`}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#151924] text-[10px] font-semibold text-slate-200 hover:border-violet-500/40"
              >
                <span
                  className={`h-2 w-2 rounded-full ${PRIORITY_META[quickPriority].dot}`}
                />
              </button>
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder={
                  viewMode === "today"
                    ? "Add today's task..."
                    : "Add pending task..."
                }
                maxLength={300}
                className="h-7 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#151924] px-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                disabled={addingTask || !quickTitle.trim()}
                aria-label="Add task"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white transition hover:bg-violet-500 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          {/* Non-blocking error / timeout bar */}
          {(actionError || tasksHook.error || (tasksHook.timedOut && !tasksHook.hasServerSnapshot && isOnline)) && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rose-500/20 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
              <span className="truncate">
                {actionError ||
                  tasksHook.error ||
                  "Firestore connection timed out."}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleRetrySync}
                  className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-rose-100 hover:bg-rose-500/40"
                >
                  Retry
                </button>
                {actionError && (
                  <button
                    type="button"
                    onClick={() => setActionError("")}
                    aria-label="Dismiss error"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Scrollable task list */}
          <main className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
            {tasksHook.loading && tasksHook.tasks.length === 0 ? (
              <div className="space-y-1.5" aria-busy="true">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-10 animate-pulse rounded-lg border border-white/[0.06] bg-[#131620]"
                  />
                ))}
              </div>
            ) : (tasksHook.error ||
                (tasksHook.timedOut && !tasksHook.hasServerSnapshot)) &&
              tasksHook.tasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-amber-500/25 bg-[#131620] p-4 text-center">
                <AlertCircle className="h-4 w-4 text-amber-400" />
                <p className="mt-1.5 text-xs font-medium text-slate-200">
                  Unable to load tasks
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  {tasksHook.error ||
                    "Firestore did not respond within 5 seconds."}
                </p>
                <button
                  type="button"
                  onClick={handleRetrySync}
                  className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-violet-500"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Retry Connection</span>
                </button>
              </div>
            ) : visibleTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#11141c] px-4 py-8 text-center">
                <p className="text-xs font-medium text-slate-300">
                  {viewMode === "today"
                    ? "No tasks due today or overdue"
                    : "No pending tasks"}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Use the quick input above to add one.
                </p>
              </div>
            ) : (
              visibleTasks.map((task) => {
                const pMeta =
                  PRIORITY_META[task.priority] || PRIORITY_META.medium;
                const { dueKey, isOverdue } = classifyTaskSchedule(
                  task,
                  timezone
                );
                const isEditing = editingTaskId === task.id;
                const isConfirmDelete = confirmDeleteId === task.id;

                if (isEditing) {
                  return (
                    <div
                      key={task.id}
                      className="space-y-1.5 rounded-lg border border-violet-500/40 bg-[#151824] p-2"
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        maxLength={300}
                        autoFocus
                        className="w-full rounded border border-white/10 bg-[#0c0e14] px-2 py-1 text-xs text-slate-100 outline-none focus:border-violet-500"
                      />
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          <select
                            aria-label="Task priority"
                            value={editPriority}
                            onChange={(e) => setEditPriority(e.target.value)}
                            className="rounded border border-white/10 bg-[#0c0e14] px-1.5 py-0.5 text-[11px] text-slate-200 outline-none"
                          >
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                          <input
                            type="date"
                            aria-label="Due date"
                            value={editDueDate}
                            onChange={(e) => setEditDueDate(e.target.value)}
                            className="rounded border border-white/10 bg-[#0c0e14] px-1.5 py-0.5 text-[11px] text-slate-200 outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingTaskId(null)}
                            className="rounded px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-white/10"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEdit(task)}
                            className="rounded bg-violet-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-violet-500 disabled:opacity-50"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={task.id}
                    className={`group flex items-start gap-2 rounded-lg border px-2 py-1.5 transition ${
                      task.completed
                        ? "border-white/[0.04] bg-[#10131b] opacity-60"
                        : isOverdue
                          ? "border-rose-500/30 bg-[#15141c]"
                          : "border-white/[0.08] bg-[#131620] hover:border-violet-500/30"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => tasksHook.toggleComplete(task)}
                      aria-label={
                        task.completed
                          ? `Mark "${task.title}" incomplete`
                          : `Mark "${task.title}" complete`
                      }
                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-slate-500/60 transition hover:border-violet-400"
                    >
                      {task.completed && (
                        <span className="flex h-full w-full items-center justify-center rounded-[3px] bg-violet-600 text-white">
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        </span>
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs leading-snug break-words ${
                          task.completed
                            ? "text-slate-400 line-through"
                            : "text-slate-100"
                        }`}
                      >
                        {task.title}
                      </p>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1 py-0.2 font-medium ${pMeta.pill}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${pMeta.dot}`} />
                          <span>{pMeta.label}</span>
                        </span>

                        {dueKey && (
                          <span
                            className={
                              isOverdue
                                ? "font-medium text-rose-300"
                                : "text-slate-400"
                            }
                          >
                            {isOverdue
                              ? `Overdue · ${formatDueDateLabel(dueKey, timezone)}`
                              : formatDueDateLabel(dueKey, timezone)}
                          </span>
                        )}

                        {task._hasPendingWrites && (
                          <span className="inline-flex items-center gap-0.5 text-amber-300">
                            <Clock className="h-2.5 w-2.5" />
                            <span>Pending</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {isConfirmDelete ? (
                      <div className="flex shrink-0 items-center gap-1 text-[10px]">
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(task.id)}
                          className="rounded bg-rose-600 px-1.5 py-0.5 font-medium text-white hover:bg-rose-500"
                        >
                          Del
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded px-1 py-0.5 text-slate-400 hover:bg-white/10"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => startEditing(task)}
                          aria-label={`Edit "${task.title}"`}
                          className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-slate-200"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(task.id)}
                          aria-label={`Delete "${task.title}"`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </main>
        </div>
      )}
    </div>
  );
}
