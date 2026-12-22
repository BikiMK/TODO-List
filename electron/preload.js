const { contextBridge, ipcRenderer } = require("electron");

const STATE_CHANNEL = "focusflow:window-state-changed";
const TIMER_STATE_CHANNEL = "focusflow:timer-state-changed";

contextBridge.exposeInMainWorld("focusflowDesktop", {
  isDesktop: true,
  getWindowState: () => ipcRenderer.invoke("focusflow:get-window-state"),
  setAlwaysOnTop: (enabled) =>
    ipcRenderer.invoke("focusflow:set-always-on-top", Boolean(enabled)),
  setAdaptiveTransparency: (enabled) =>
    ipcRenderer.invoke("focusflow:set-adaptive-transparency", Boolean(enabled)),
  setInactiveOpacity: (opacity) =>
    ipcRenderer.invoke("focusflow:set-inactive-opacity", Number(opacity)),
  setLaunchOnStartup: (enabled) =>
    ipcRenderer.invoke("focusflow:set-launch-on-startup", Boolean(enabled)),
  minimizeWindow: () => ipcRenderer.invoke("focusflow:minimize"),
  closeToTray: () => ipcRenderer.invoke("focusflow:close-to-tray"),
  openExternalApp: (url) => ipcRenderer.invoke("focusflow:open-external", url),
  getOAuthConfig: () => ipcRenderer.invoke("focusflow:get-oauth-config"),
  saveOAuthClientId: (clientId) =>
    ipcRenderer.invoke("focusflow:save-oauth-client-id", clientId),
  startGoogleSignIn: (fallbackClientId) =>
    ipcRenderer.invoke("focusflow:start-google-signin", fallbackClientId),
  onWindowStateChange: (callback) => {
    if (typeof callback !== "function") return () => {};
    const handler = (_event, state) => callback(state);
    ipcRenderer.on(STATE_CHANNEL, handler);
    return () => ipcRenderer.removeListener(STATE_CHANNEL, handler);
  },

  // Stopwatch & Countdown Timer (Electron desktop exclusive)
  getTimerState: () => ipcRenderer.invoke("focusflow:timer-get-state"),
  setTimerTab: (tab) => ipcRenderer.invoke("focusflow:timer-set-tab", tab),
  stopwatchStart: () => ipcRenderer.invoke("focusflow:stopwatch-start"),
  stopwatchPause: () => ipcRenderer.invoke("focusflow:stopwatch-pause"),
  stopwatchReset: () => ipcRenderer.invoke("focusflow:stopwatch-reset"),
  stopwatchLap: () => ipcRenderer.invoke("focusflow:stopwatch-lap"),
  stopwatchClearLaps: () => ipcRenderer.invoke("focusflow:stopwatch-clear-laps"),
  timerSetDuration: (ms) =>
    ipcRenderer.invoke("focusflow:timer-set-duration", Number(ms)),
  timerStart: (durationMs) =>
    ipcRenderer.invoke(
      "focusflow:timer-start",
      typeof durationMs === "number" ? Number(durationMs) : null
    ),
  timerPause: () => ipcRenderer.invoke("focusflow:timer-pause"),
  timerReset: () => ipcRenderer.invoke("focusflow:timer-reset"),
  timerAddTime: (deltaMs) =>
    ipcRenderer.invoke("focusflow:timer-add-time", Number(deltaMs)),
  timerDismissAlarm: () => ipcRenderer.invoke("focusflow:timer-dismiss-alarm"),
  timerSetMuted: (muted) =>
    ipcRenderer.invoke("focusflow:timer-set-muted", Boolean(muted)),
  onTimerStateChange: (callback) => {
    if (typeof callback !== "function") return () => {};
    const handler = (_event, state) => callback(state);
    ipcRenderer.on(TIMER_STATE_CHANNEL, handler);
    return () => ipcRenderer.removeListener(TIMER_STATE_CHANNEL, handler);
  },
});
