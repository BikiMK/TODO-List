"use client";

import { useEffect, useState } from "react";
import {
  isAndroidDevice,
  isAndroidStandalonePwa,
} from "@/utils/platform";

const LAUNCH_SPLASH_KEY = "focusflow_launch_splash_done";
const SPLASH_HOLD_MS = 380;
const SPLASH_TOTAL_MS = 680;

let hasEvaluatedColdLaunch = false;

function isReturningFromExternalAuth() {
  if (typeof window === "undefined") return false;
  const search = window.location.search || "";
  const hash = window.location.hash || "";
  if (
    search.includes("code=") ||
    search.includes("state=") ||
    hash.includes("id_token=")
  ) {
    return true;
  }
  const ref = document.referrer || "";
  return (
    ref.includes("accounts.google.com") ||
    ref.includes("firebaseapp.com") ||
    ref.includes("/__/auth/")
  );
}

export default function AndroidSplashOverlay() {
  const [phase, setPhase] = useState("idle"); // "idle" | "showing" | "fading" | "done"

  useEffect(() => {
    if (typeof window === "undefined") return;

    const android = isAndroidDevice();
    if (!android) return;

    document.documentElement.setAttribute("data-android", "true");

    if (hasEvaluatedColdLaunch) return;

    const shouldPlaySplash =
      isAndroidStandalonePwa() &&
      !isReturningFromExternalAuth() &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let alreadyPlayed = false;
    try {
      alreadyPlayed = window.sessionStorage.getItem(LAUNCH_SPLASH_KEY) === "1";
    } catch {
      // Ignore restricted sessionStorage
    }

    if (!shouldPlaySplash || alreadyPlayed) {
      hasEvaluatedColdLaunch = true;
      try {
        window.sessionStorage.setItem(LAUNCH_SPLASH_KEY, "1");
      } catch {
        // Ignore
      }
      return;
    }

    let holdTimer = null;
    let doneTimer = null;
    const startFrame = window.requestAnimationFrame(() => {
      if (hasEvaluatedColdLaunch) return;
      hasEvaluatedColdLaunch = true;
      try {
        window.sessionStorage.setItem(LAUNCH_SPLASH_KEY, "1");
      } catch {
        // Ignore
      }

      setPhase("showing");
      document.documentElement.setAttribute("data-android-reveal", "true");

      holdTimer = window.setTimeout(() => {
        setPhase("fading");
      }, SPLASH_HOLD_MS);

      doneTimer = window.setTimeout(() => {
        setPhase("done");
        document.documentElement.removeAttribute("data-android-reveal");
      }, SPLASH_TOTAL_MS);
    });

    return () => {
      window.cancelAnimationFrame(startFrame);
      if (holdTimer) window.clearTimeout(holdTimer);
      if (doneTimer) window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase !== "showing" && phase !== "fading") {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={`android-splash-screen fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[#0f1115] ${
        phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative flex flex-col items-center">
        <div className="android-splash-glow pointer-events-none absolute -inset-6 rounded-full bg-violet-600/25 blur-2xl" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192x192.png"
          alt="FocusFlow"
          width={72}
          height={72}
          className="android-splash-logo relative h-[72px] w-[72px] rounded-2xl shadow-[0_0_28px_rgba(124,58,237,0.45)]"
        />
        <span className="android-splash-title relative mt-3.5 text-lg font-semibold tracking-tight text-slate-100">
          FocusFlow
        </span>
      </div>
    </div>
  );
}
