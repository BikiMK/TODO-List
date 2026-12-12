const { contextBridge, ipcRenderer } = require("electron");

const STATE_CHANNEL = "focusflow:window-state-changed";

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
});
