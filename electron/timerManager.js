const fs = require("fs");
const path = require("path");

const DEFAULT_TIMER_DURATION_MS = 25 * 60 * 1000;
const MAX_TIMER_DURATION_MS = (99 * 3600 + 59 * 60 + 59) * 1000;
const MAX_TIMEOUT_MS = 2147483647;
const MAX_LAPS = 500;
const VALID_TABS = new Set(["tasks", "stopwatch", "timer"]);

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function createDefaultState() {
  return {
    version: 1,
    activeTab: "tasks",
    stopwatch: {
      running: false,
      accumulatedMs: 0,
      startedAtMs: null,
      laps: [],
    },
    timer: {
      running: false,
      durationMs: DEFAULT_TIMER_DURATION_MS,
      remainingMs: DEFAULT_TIMER_DURATION_MS,
      deadlineMs: null,
      completed: false,
      alarmActive: false,
      muted: false,
      completedEventId: 0,
    },
  };
}

function computeStopwatchElapsedMs(sw, now = Date.now()) {
  if (!sw) return 0;
  const base = Math.max(0, Number(sw.accumulatedMs) || 0);
  if (sw.running && typeof sw.startedAtMs === "number") {
    return base + Math.max(0, now - sw.startedAtMs);
  }
  return base;
}

function computeTimerRemainingMs(timer, now = Date.now()) {
  if (!timer) return 0;
  if (timer.running && typeof timer.deadlineMs === "number") {
    return Math.max(0, timer.deadlineMs - now);
  }
  return Math.max(0, Number(timer.remainingMs) || 0);
}

function sanitizeLap(lap, fallbackIndex) {
  if (!lap || typeof lap !== "object") return null;
  const lapMs = Math.max(0, Math.round(Number(lap.lapMs) || 0));
  const totalMs = Math.max(0, Math.round(Number(lap.totalMs) || 0));
  return {
    id:
      typeof lap.id === "string" && lap.id
        ? lap.id
        : `lap-${fallbackIndex}-${totalMs}`,
    index: clampNumber(lap.index, 1, 9999, fallbackIndex),
    lapMs,
    totalMs,
    recordedAt:
      typeof lap.recordedAt === "string" ? lap.recordedAt : new Date().toISOString(),
  };
}

function createTimerManager({
  stateFilePath,
  onStateChange = () => {},
  onTimerCompleted = () => {},
  nowFn = () => Date.now(),
} = {}) {
  let state = createDefaultState();
  let completionTimer = null;

  function clearCompletionSchedule() {
    if (completionTimer) {
      clearTimeout(completionTimer);
      completionTimer = null;
    }
  }

  function persistState() {
    if (!stateFilePath) return;
    try {
      fs.mkdirSync(path.dirname(stateFilePath), { recursive: true });
      fs.writeFileSync(stateFilePath, JSON.stringify(state), "utf8");
    } catch {
      // Non-fatal persistence write error
    }
  }

  function getSnapshot(now = nowFn()) {
    return {
      activeTab: state.activeTab,
      serverNowMs: now,
      stopwatch: {
        running: state.stopwatch.running,
        accumulatedMs: state.stopwatch.accumulatedMs,
        startedAtMs: state.stopwatch.startedAtMs,
        elapsedMs: computeStopwatchElapsedMs(state.stopwatch, now),
        laps: state.stopwatch.laps.map((l) => ({ ...l })),
      },
      timer: {
        running: state.timer.running,
        durationMs: state.timer.durationMs,
        remainingMs: computeTimerRemainingMs(state.timer, now),
        deadlineMs: state.timer.deadlineMs,
        completed: state.timer.completed,
        alarmActive: state.timer.alarmActive,
        muted: state.timer.muted,
        completedEventId: state.timer.completedEventId,
      },
    };
  }

  function scheduleCompletionCheck() {
    clearCompletionSchedule();
    if (!state.timer.running || typeof state.timer.deadlineMs !== "number") {
      return;
    }
    const now = nowFn();
    const delayMs = Math.max(0, state.timer.deadlineMs - now);
    completionTimer = setTimeout(
      () => {
        reconcile();
      },
      Math.min(delayMs, MAX_TIMEOUT_MS)
    );
  }

  function notifyChange() {
    onStateChange(getSnapshot());
  }

  function reconcile(suppressNotification = false) {
    const now = nowFn();
    if (state.timer.running && typeof state.timer.deadlineMs === "number") {
      if (now >= state.timer.deadlineMs) {
        clearCompletionSchedule();
        state.timer.running = false;
        state.timer.remainingMs = 0;
        state.timer.deadlineMs = null;
        state.timer.completed = true;
        if (suppressNotification) {
          state.timer.alarmActive = false;
        } else {
          state.timer.alarmActive = true;
          state.timer.completedEventId += 1;
        }
        persistState();
        const snapshot = getSnapshot(now);
        onStateChange(snapshot);
        if (!suppressNotification) {
          onTimerCompleted(snapshot);
        }
        return true;
      }
      scheduleCompletionCheck();
    }
    return false;
  }

  function load() {
    const now = nowFn();
    const defaults = createDefaultState();
    try {
      if (stateFilePath && fs.existsSync(stateFilePath)) {
        const raw = fs.readFileSync(stateFilePath, "utf8");
        const parsed = JSON.parse(raw);

        const activeTab = VALID_TABS.has(parsed.activeTab)
          ? parsed.activeTab
          : defaults.activeTab;

        const swRaw = parsed.stopwatch || {};
        const swRunning = Boolean(swRaw.running && typeof swRaw.startedAtMs === "number");
        const swAccumulated = Math.max(0, Number(swRaw.accumulatedMs) || 0);
        const swStartedAt = swRunning
          ? Math.min(now, Number(swRaw.startedAtMs))
          : null;
        const rawLaps = Array.isArray(swRaw.laps) ? swRaw.laps : [];
        const laps = rawLaps
          .slice(0, MAX_LAPS)
          .map((lap, idx) => sanitizeLap(lap, rawLaps.length - idx))
          .filter(Boolean);

        const tmRaw = parsed.timer || {};
        const durationMs = clampNumber(
          tmRaw.durationMs,
          1000,
          MAX_TIMER_DURATION_MS,
          DEFAULT_TIMER_DURATION_MS
        );
        const muted = Boolean(tmRaw.muted);
        const completedEventId = Math.max(0, Math.floor(Number(tmRaw.completedEventId) || 0));

        let tmRunning = Boolean(tmRaw.running && typeof tmRaw.deadlineMs === "number");
        let deadlineMs = tmRunning ? Number(tmRaw.deadlineMs) : null;
        let remainingMs = clampNumber(
          tmRaw.remainingMs,
          0,
          MAX_TIMER_DURATION_MS,
          durationMs
        );
        let completed = Boolean(tmRaw.completed);

        // If the timer expired while the app was closed, restore into completed state
        // silently without replaying the alarm.
        if (tmRunning && deadlineMs <= now) {
          tmRunning = false;
          deadlineMs = null;
          remainingMs = 0;
          completed = true;
        }

        state = {
          version: 1,
          activeTab,
          stopwatch: {
            running: swRunning,
            accumulatedMs: swAccumulated,
            startedAtMs: swStartedAt,
            laps,
          },
          timer: {
            running: tmRunning,
            durationMs,
            remainingMs,
            deadlineMs,
            completed,
            alarmActive: false,
            muted,
            completedEventId,
          },
        };
      } else {
        state = defaults;
      }
    } catch {
      state = defaults;
    }

    persistState();
    scheduleCompletionCheck();
    return getSnapshot(now);
  }

  function setActiveTab(tab) {
    if (!VALID_TABS.has(tab)) return getSnapshot();
    if (state.activeTab !== tab) {
      state.activeTab = tab;
      persistState();
      notifyChange();
    }
    return getSnapshot();
  }

  function stopwatchStart() {
    if (!state.stopwatch.running) {
      state.stopwatch.running = true;
      state.stopwatch.startedAtMs = nowFn();
      persistState();
      notifyChange();
    }
    return getSnapshot();
  }

  function stopwatchPause() {
    if (state.stopwatch.running) {
      const now = nowFn();
      state.stopwatch.accumulatedMs = computeStopwatchElapsedMs(state.stopwatch, now);
      state.stopwatch.running = false;
      state.stopwatch.startedAtMs = null;
      persistState();
      notifyChange();
    }
    return getSnapshot();
  }

  function stopwatchReset() {
    state.stopwatch = {
      running: false,
      accumulatedMs: 0,
      startedAtMs: null,
      laps: [],
    };
    persistState();
    notifyChange();
    return getSnapshot();
  }

  function stopwatchLap() {
    if (!state.stopwatch.running) return getSnapshot();
    const now = nowFn();
    const totalMs = Math.round(computeStopwatchElapsedMs(state.stopwatch, now));
    const prevLap = state.stopwatch.laps[0];
    const prevTotalMs = prevLap ? prevLap.totalMs : 0;
    const lapMs = Math.max(0, totalMs - prevTotalMs);
    const nextIndex = prevLap ? prevLap.index + 1 : 1;

    const lapEntry = {
      id: `lap-${nextIndex}-${now}`,
      index: nextIndex,
      lapMs,
      totalMs,
      recordedAt: new Date(now).toISOString(),
    };

    state.stopwatch.laps = [lapEntry, ...state.stopwatch.laps].slice(0, MAX_LAPS);
    persistState();
    notifyChange();
    return getSnapshot();
  }

  function stopwatchClearLaps() {
    if (state.stopwatch.laps.length > 0) {
      state.stopwatch.laps = [];
      persistState();
      notifyChange();
    }
    return getSnapshot();
  }

  function timerSetDuration(durationMs) {
    const cleanMs = clampNumber(
      Math.round(Number(durationMs) || 0),
      1000,
      MAX_TIMER_DURATION_MS,
      DEFAULT_TIMER_DURATION_MS
    );
    clearCompletionSchedule();
    state.timer.running = false;
    state.timer.durationMs = cleanMs;
    state.timer.remainingMs = cleanMs;
    state.timer.deadlineMs = null;
    state.timer.completed = false;
    state.timer.alarmActive = false;
    persistState();
    notifyChange();
    return getSnapshot();
  }

  function timerStart(optionalDurationMs = null) {
    const now = nowFn();
    clearCompletionSchedule();

    if (typeof optionalDurationMs === "number" && Number.isFinite(optionalDurationMs)) {
      const cleanMs = clampNumber(
        Math.round(optionalDurationMs),
        1000,
        MAX_TIMER_DURATION_MS,
        DEFAULT_TIMER_DURATION_MS
      );
      state.timer.durationMs = cleanMs;
      state.timer.remainingMs = cleanMs;
      state.timer.completed = false;
    } else if (state.timer.completed || state.timer.remainingMs <= 0) {
      state.timer.remainingMs = state.timer.durationMs;
      state.timer.completed = false;
    }

    if (state.timer.running && typeof state.timer.deadlineMs === "number") {
      return getSnapshot(now);
    }

    const startRemaining = clampNumber(
      state.timer.remainingMs,
      1000,
      MAX_TIMER_DURATION_MS,
      state.timer.durationMs
    );

    state.timer.running = true;
    state.timer.remainingMs = startRemaining;
    state.timer.deadlineMs = now + startRemaining;
    state.timer.completed = false;
    state.timer.alarmActive = false;

    persistState();
    scheduleCompletionCheck();
    notifyChange();
    return getSnapshot(now);
  }

  function timerPause() {
    if (state.timer.running) {
      const now = nowFn();
      clearCompletionSchedule();
      const remaining = computeTimerRemainingMs(state.timer, now);
      if (remaining <= 0) {
        reconcile();
        return getSnapshot(now);
      }
      state.timer.running = false;
      state.timer.remainingMs = remaining;
      state.timer.deadlineMs = null;
      persistState();
      notifyChange();
    }
    return getSnapshot();
  }

  function timerReset() {
    clearCompletionSchedule();
    state.timer.running = false;
    state.timer.remainingMs = state.timer.durationMs;
    state.timer.deadlineMs = null;
    state.timer.completed = false;
    state.timer.alarmActive = false;
    persistState();
    notifyChange();
    return getSnapshot();
  }

  function timerAddTime(deltaMs) {
    const cleanDelta = clampNumber(
      Math.round(Number(deltaMs) || 0),
      1000,
      MAX_TIMER_DURATION_MS,
      0
    );
    if (cleanDelta <= 0) return getSnapshot();

    const now = nowFn();
    if (state.timer.running && typeof state.timer.deadlineMs === "number") {
      const currentRemaining = computeTimerRemainingMs(state.timer, now);
      const nextRemaining = Math.min(
        MAX_TIMER_DURATION_MS,
        currentRemaining + cleanDelta
      );
      state.timer.deadlineMs = now + nextRemaining;
      state.timer.remainingMs = nextRemaining;
      state.timer.durationMs = Math.min(
        MAX_TIMER_DURATION_MS,
        Math.max(state.timer.durationMs, nextRemaining)
      );
      state.timer.completed = false;
      state.timer.alarmActive = false;
      persistState();
      scheduleCompletionCheck();
      notifyChange();
    } else if (!state.timer.completed && state.timer.remainingMs > 0) {
      const nextRemaining = Math.min(
        MAX_TIMER_DURATION_MS,
        state.timer.remainingMs + cleanDelta
      );
      state.timer.remainingMs = nextRemaining;
      state.timer.durationMs = Math.min(
        MAX_TIMER_DURATION_MS,
        Math.max(state.timer.durationMs, nextRemaining)
      );
      persistState();
      notifyChange();
    }
    return getSnapshot(now);
  }

  function timerDismissAlarm() {
    if (state.timer.alarmActive) {
      state.timer.alarmActive = false;
      persistState();
      notifyChange();
    }
    return getSnapshot();
  }

  function timerSetMuted(muted) {
    const nextMuted = Boolean(muted);
    if (state.timer.muted !== nextMuted) {
      state.timer.muted = nextMuted;
      persistState();
      notifyChange();
    }
    return getSnapshot();
  }

  function prepareForQuit() {
    const now = nowFn();
    clearCompletionSchedule();
    // Never keep active alarm flagged on disk across restarts
    if (state.timer.alarmActive) {
      state.timer.alarmActive = false;
    }
    if (state.timer.running && typeof state.timer.deadlineMs === "number") {
      state.timer.remainingMs = computeTimerRemainingMs(state.timer, now);
    }
    persistState();
  }

  function dispose() {
    clearCompletionSchedule();
  }

  return {
    load,
    getSnapshot,
    reconcile,
    setActiveTab,
    stopwatchStart,
    stopwatchPause,
    stopwatchReset,
    stopwatchLap,
    stopwatchClearLaps,
    timerSetDuration,
    timerStart,
    timerPause,
    timerReset,
    timerAddTime,
    timerDismissAlarm,
    timerSetMuted,
    prepareForQuit,
    dispose,
  };
}

module.exports = {
  DEFAULT_TIMER_DURATION_MS,
  MAX_TIMER_DURATION_MS,
  computeStopwatchElapsedMs,
  computeTimerRemainingMs,
  createTimerManager,
};
