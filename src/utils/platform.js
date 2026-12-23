/**
 * Client-only platform helpers used to scope mobile launch and UI animations
 * strictly to Android devices without affecting desktop browsers or the
 * Windows Electron desktop widget.
 */

export function isDesktopWidgetEnvironment() {
  if (typeof window === "undefined") return false;
  if (window.focusflowDesktop?.isDesktop) return true;
  return window.location.pathname.startsWith("/widget");
}

export function isAndroidDevice() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  if (isDesktopWidgetEnvironment()) return false;
  if (/Android/i.test(navigator.userAgent || "")) return true;
  if (/Android/i.test(navigator.userAgentData?.platform || "")) return true;
  return false;
}

export function isStandalonePwa() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    window.navigator.standalone === true
  );
}

export function isAndroidStandalonePwa() {
  return isAndroidDevice() && isStandalonePwa();
}
