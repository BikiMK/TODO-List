"use client";

import { useSyncExternalStore } from "react";
import { isAndroidDevice } from "@/utils/platform";

function subscribeNoop() {
  return () => {};
}

function getClientSnapshot() {
  return isAndroidDevice();
}

function getServerSnapshot() {
  return false;
}

/**
 * Hydration-safe hook returning true only on Android mobile web/PWA,
 * strictly excluding desktop browsers and the Windows Electron widget.
 */
export function useIsAndroid() {
  return useSyncExternalStore(
    subscribeNoop,
    getClientSnapshot,
    getServerSnapshot
  );
}
