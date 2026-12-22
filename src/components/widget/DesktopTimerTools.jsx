"use client";

import { useState } from "react";
import {
  BellOff,
  Flag,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";

const PRESET_MINUTES = [5, 15, 25, 30, 45, 60];

export function formatStopwatchHms(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatCountdownHms(ms) {
  const safeMs = Math.max(0, Number(ms) || 0);
  const totalSec = safeMs === 0 ? 0 : Math.ceil(safeMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatCompactTitlebarDuration(ms, isCountdown = false) {
  const safeMs = Math.max(0, Number(ms) || 0);
  const totalSec = isCountdown
    ? safeMs === 0
      ? 0
      : Math.ceil(safeMs / 1000)
    : Math.floor(safeMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function msToHmsParts(ms) {
  const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  return {
    hours: Math.floor(totalSec / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}

export function StopwatchPanel({
  stopwatch,
  elapsedMs,
  onStart,
  onPause,
  onReset,
  onLap,
  onClearLaps,
}) {
  const running = Boolean(stopwatch?.running);
  const laps = Array.isArray(stopwatch?.laps) ? stopwatch.laps : [];
  const hasElapsed = elapsedMs >= 1000 || (stopwatch?.accumulatedMs || 0) > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col p-2.5">
      {/* Main readout card */}
      <div className="shrink-0 rounded-xl border border-white/[0.08] bg-[#131620] p-3 text-center">
        <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              running
                ? "animate-pulse bg-violet-400"
                : hasElapsed
                  ? "bg-amber-400"
                  : "bg-slate-500"
            }`}
          />
          <span>{running ? "Running" : hasElapsed ? "Paused" : "Ready"}</span>
        </div>

        <p
          aria-label="Stopwatch elapsed time"
          className="mt-1 font-mono text-3xl font-semibold tracking-tight text-slate-100 tabular-nums"
        >
          {formatStopwatchHms(elapsedMs)}
        </p>

        {/* Controls */}
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {running ? (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-200 ring-1 ring-amber-500/35 transition hover:bg-amber-500/30"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStart}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-violet-500"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{hasElapsed ? "Resume" : "Start"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLap}
            disabled={!running}
            title="Record lap"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-[#171b27] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-violet-500/40 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Flag className="h-3.5 w-3.5 text-violet-300" />
            <span>Lap</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            disabled={!running && !hasElapsed && laps.length === 0}
            title="Reset stopwatch"
            aria-label="Reset stopwatch"
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#171b27] p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Lap History */}
      <div className="mt-2.5 flex min-h-0 flex-1 flex-col rounded-xl border border-white/[0.08] bg-[#11141c]">
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-2.5 py-1.5">
          <span className="text-[11px] font-medium text-slate-300">
            Laps{laps.length > 0 ? ` (${laps.length})` : ""}
          </span>
          {laps.length > 0 && (
            <button
              type="button"
              onClick={onClearLaps}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 transition hover:bg-white/10 hover:text-rose-300"
            >
              <Trash2 className="h-2.5 w-2.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {laps.length === 0 ? (
            <div className="flex h-full min-h-[96px] items-center justify-center px-3 text-center text-[11px] text-slate-500">
              Press Lap while running to record split and total durations.
            </div>
          ) : (
            <div className="space-y-1">
              {laps.map((lap) => (
                <div
                  key={lap.id}
                  className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-[#151924] px-2 py-1 text-[11px]"
                >
                  <span className="font-medium text-violet-300 tabular-nums">
                    #{lap.index}
                  </span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    +{formatStopwatchHms(lap.lapMs)}
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    {formatStopwatchHms(lap.totalMs)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CountdownTimerPanel({
  timer,
  remainingMs,
  onSetDuration,
  onStart,
  onPause,
  onReset,
  onAddTime,
  onDismissAlarm,
  onToggleMute,
}) {
  const running = Boolean(timer?.running);
  const completed = Boolean(timer?.completed);
  const alarmActive = Boolean(timer?.alarmActive);
  const muted = Boolean(timer?.muted);
  const durationMs = Math.max(1000, Number(timer?.durationMs) || 25 * 60 * 1000);
  const safeRemainingMs = Math.max(0, Number(remainingMs) || 0);
  const isPausedMidway = !running && !completed && safeRemainingMs < durationMs && safeRemainingMs > 0;

  const [draftEdits, setDraftEdits] = useState(null);
  const baseParts = draftEdits ?? msToHmsParts(durationMs);

  const progressPct = Math.min(
    100,
    Math.max(0, durationMs > 0 ? (safeRemainingMs / durationMs) * 100 : 0)
  );

  const applyParts = (nextParts) => {
    const h = Math.min(99, Math.max(0, Math.floor(Number(nextParts.hours) || 0)));
    const m = Math.min(59, Math.max(0, Math.floor(Number(nextParts.minutes) || 0)));
    const s = Math.min(59, Math.max(0, Math.floor(Number(nextParts.seconds) || 0)));
    const clean = { hours: h, minutes: m, seconds: s };
    setDraftEdits(clean);
    const totalMs = (h * 3600 + m * 60 + s) * 1000;
    if (totalMs >= 1000) {
      onSetDuration(totalMs);
    }
  };

  const handleSelectPreset = (minutes) => {
    setDraftEdits(null);
    onSetDuration(minutes * 60 * 1000);
  };

  const handleStartClick = () => {
    if (draftEdits) {
      const totalMs =
        (draftEdits.hours * 3600 +
          draftEdits.minutes * 60 +
          draftEdits.seconds) *
        1000;
      setDraftEdits(null);
      onStart(totalMs >= 1000 ? totalMs : undefined);
      return;
    }
    onStart();
  };

  const handleResetClick = () => {
    setDraftEdits(null);
    onReset();
  };

  const hasValidDraft =
    baseParts.hours * 3600 + baseParts.minutes * 60 + baseParts.seconds > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5">
      {/* Alarm / Completion Alert Banner */}
      {(alarmActive || completed) && (
        <div
          className={`flex shrink-0 items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
            alarmActive
              ? "border-violet-500/50 bg-violet-500/15 text-violet-100"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          <span className="font-medium">
            {alarmActive ? "Time's up! Countdown finished." : "Countdown completed"}
          </span>
          {alarmActive && (
            <button
              type="button"
              onClick={onDismissAlarm}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-violet-600 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-violet-500"
            >
              <BellOff className="h-3 w-3" />
              <span>Dismiss</span>
            </button>
          )}
        </div>
      )}

      {/* Readout + Progress Bar */}
      <div className="shrink-0 rounded-xl border border-white/[0.08] bg-[#131620] p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                alarmActive
                  ? "animate-pulse bg-rose-400"
                  : running
                    ? "animate-pulse bg-violet-400"
                    : completed
                      ? "bg-emerald-400"
                      : isPausedMidway
                        ? "bg-amber-400"
                        : "bg-slate-500"
              }`}
            />
            <span>
              {alarmActive
                ? "Alarm Active"
                : running
                  ? "Counting Down"
                  : completed
                    ? "Completed"
                    : isPausedMidway
                      ? "Paused"
                      : "Ready"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onToggleMute(!muted)}
            title={muted ? "Unmute timer alarm" : "Mute timer alarm"}
            aria-label={muted ? "Unmute timer alarm" : "Mute timer alarm"}
            className={`flex h-6 items-center gap-1 rounded-md px-1.5 text-[10px] font-medium transition ${
              muted
                ? "bg-white/[0.06] text-slate-400 hover:text-slate-200"
                : "bg-violet-500/15 text-violet-300 hover:bg-violet-500/25"
            }`}
          >
            {muted ? (
              <>
                <VolumeX className="h-3 w-3" />
                <span>Muted</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3 w-3" />
                <span>Sound</span>
              </>
            )}
          </button>
        </div>

        <p
          aria-label="Countdown remaining time"
          className="mt-1.5 text-center font-mono text-3xl font-semibold tracking-tight text-slate-100 tabular-nums"
        >
          {formatCountdownHms(safeRemainingMs)}
        </p>

        {/* Subtle linear progress bar */}
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ${
              alarmActive
                ? "bg-rose-500"
                : completed
                  ? "bg-emerald-500"
                  : "bg-violet-500"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Controls */}
        <div className="mt-3 flex items-center gap-1.5">
          {running ? (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-200 ring-1 ring-amber-500/35 transition hover:bg-amber-500/30"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartClick}
              disabled={!hasValidDraft && safeRemainingMs <= 0}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{isPausedMidway ? "Resume" : completed ? "Restart" : "Start"}</span>
            </button>
          )}

          {(running || isPausedMidway) && (
            <>
              <button
                type="button"
                onClick={() => onAddTime(60 * 1000)}
                title="Add 1 minute"
                className="inline-flex items-center justify-center gap-0.5 rounded-lg border border-white/10 bg-[#171b27] px-2 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-violet-500/40 hover:bg-white/10"
              >
                <Plus className="h-2.5 w-2.5 text-violet-300" />
                <span>1m</span>
              </button>
              <button
                type="button"
                onClick={() => onAddTime(5 * 60 * 1000)}
                title="Add 5 minutes"
                className="inline-flex items-center justify-center gap-0.5 rounded-lg border border-white/10 bg-[#171b27] px-2 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-violet-500/40 hover:bg-white/10"
              >
                <Plus className="h-2.5 w-2.5 text-violet-300" />
                <span>5m</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleResetClick}
            title="Reset timer"
            aria-label="Reset timer"
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#171b27] p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Presets */}
      <div className="shrink-0 rounded-xl border border-white/[0.08] bg-[#11141c] p-2.5">
        <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
          Quick Presets
        </p>
        <div className="grid grid-cols-6 gap-1">
          {PRESET_MINUTES.map((mins) => {
            const isSelected =
              !draftEdits && Math.round(durationMs / 60000) === mins && durationMs % 60000 === 0;
            return (
              <button
                key={mins}
                type="button"
                onClick={() => handleSelectPreset(mins)}
                className={`rounded-md py-1 text-[11px] font-medium tabular-nums transition ${
                  isSelected
                    ? "bg-violet-500/25 text-violet-200 ring-1 ring-violet-500/45"
                    : "border border-white/[0.07] bg-[#161a24] text-slate-300 hover:border-violet-500/35 hover:text-white"
                }`}
              >
                {mins}m
              </button>
            );
          })}
        </div>

        {/* Custom HH : MM : SS inputs */}
        <div className="mt-2.5">
          <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Custom Duration
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>Hours</span>
              <input
                type="number"
                min={0}
                max={99}
                disabled={running}
                value={baseParts.hours}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  applyParts({ ...baseParts, hours: e.target.value })
                }
                aria-label="Timer hours"
                className="w-full rounded-md border border-white/10 bg-[#0c0e14] px-2 py-1 font-mono text-xs text-slate-100 outline-none focus:border-violet-500 disabled:opacity-50"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>Minutes</span>
              <input
                type="number"
                min={0}
                max={59}
                disabled={running}
                value={baseParts.minutes}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  applyParts({ ...baseParts, minutes: e.target.value })
                }
                aria-label="Timer minutes"
                className="w-full rounded-md border border-white/10 bg-[#0c0e14] px-2 py-1 font-mono text-xs text-slate-100 outline-none focus:border-violet-500 disabled:opacity-50"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>Seconds</span>
              <input
                type="number"
                min={0}
                max={59}
                disabled={running}
                value={baseParts.seconds}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  applyParts({ ...baseParts, seconds: e.target.value })
                }
                aria-label="Timer seconds"
                className="w-full rounded-md border border-white/10 bg-[#0c0e14] px-2 py-1 font-mono text-xs text-slate-100 outline-none focus:border-violet-500 disabled:opacity-50"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
