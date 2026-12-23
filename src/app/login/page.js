"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  GraduationCap,
  Moon,
  Smartphone,
  Sun,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useIsAndroid } from "@/hooks/useIsAndroid";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, authError, isConfigured, signInWithGoogle, clearAuthError } =
    useAuth();
  const { resolvedTheme, cycleTheme } = useTheme();
  const isAndroid = useIsAndroid();
  const [signingIn, setSigningIn] = useState(false);
  const [ripple, setRipple] = useState(null);
  const signInLockRef = useRef(false);
  const rippleTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (rippleTimerRef.current) {
        clearTimeout(rippleTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  const handleGoogleSignIn = async (event) => {
    if (signInLockRef.current || signingIn || !isConfigured) {
      return;
    }

    if (isAndroid && event?.currentTarget) {
      const rect = event.currentTarget.getBoundingClientRect();
      const clientX =
        typeof event.clientX === "number" && event.clientX > 0
          ? event.clientX
          : rect.left + rect.width / 2;
      const clientY =
        typeof event.clientY === "number" && event.clientY > 0
          ? event.clientY
          : rect.top + rect.height / 2;
      const size = Math.max(rect.width, rect.height) * 1.35;
      setRipple({
        id: Date.now(),
        x: clientX - rect.left - size / 2,
        y: clientY - rect.top - size / 2,
        size,
      });
      if (rippleTimerRef.current) clearTimeout(rippleTimerRef.current);
      rippleTimerRef.current = setTimeout(() => {
        setRipple(null);
      }, 240);
    }

    signInLockRef.current = true;
    setSigningIn(true);
    clearAuthError();
    try {
      await signInWithGoogle();
    } finally {
      signInLockRef.current = false;
      setSigningIn(false);
    }
  };

  if (loading) {
    return (
      <div className="android-app-shell flex min-h-screen items-center justify-center bg-[#f8fafc] dark:bg-[#0f1115]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="android-app-shell relative flex min-h-screen flex-col justify-between bg-[#f8fafc] px-4 py-8 dark:bg-[#0f1115] sm:px-6">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-base font-bold text-white shadow-sm">
            F
          </div>
          <div>
            <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              FocusFlow
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Personal To-Do &amp; Study Planner
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={cycleTheme}
          aria-label="Toggle theme"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:bg-[#161920] dark:text-slate-300 dark:hover:bg-white/10"
        >
          {resolvedTheme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>
      </header>

      {/* Main Content */}
      <main className="mx-auto my-8 grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
        {/* Product Value Summary */}
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300">
            <Cloud className="h-3.5 w-3.5" />
            <span>Real-time Windows &amp; Android Sync</span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl">
            Stay organized across every device, every study session.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
            FocusFlow brings your daily tasks, study goals, subjects, and progress
            analytics together in a fast Progressive Web App backed by Cloud
            Firestore.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                icon: Smartphone,
                title: "PC & Android PWA",
                desc: "Install on Windows and Android with offline persistence.",
              },
              {
                icon: GraduationCap,
                title: "Study Planner",
                desc: "Track daily goals, subjects, and subtasks in one place.",
              },
              {
                icon: CheckCircle2,
                title: "Instant Sync",
                desc: "Bidirectional Firestore updates with zero manual refreshes.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-[#161920]"
                >
                  <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="mt-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sign-In Card */}
        <div className="lg:col-span-5">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-slate-200/40 dark:border-white/10 dark:bg-[#161920] dark:shadow-none sm:p-8">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Sign in to FocusFlow
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Use your Google account to keep your tasks, subjects, and study
              progress synced privately across your devices.
            </p>

            {!isConfigured && (
              <div className="mt-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-1.5">
                    <p className="font-semibold">Firebase configuration required</p>
                    <p className="leading-relaxed opacity-90">
                      Copy <code className="rounded bg-black/10 px-1 py-0.5 dark:bg-white/10">.env.example</code> to{" "}
                      <code className="rounded bg-black/10 px-1 py-0.5 dark:bg-white/10">.env.local</code>, add your
                      Firebase web app credentials, enable Google Sign-In in
                      Firebase Authentication, and restart the dev server.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {authError && (
              <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={!isConfigured || signingIn}
              aria-busy={signingIn}
              className={`mt-6 flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-[#1d212b] dark:text-slate-100 dark:hover:bg-[#252a36] ${
                isAndroid ? "android-signin-btn relative overflow-hidden" : ""
              }`}
            >
              {isAndroid && ripple && (
                <span
                  key={ripple.id}
                  aria-hidden="true"
                  className="android-btn-ripple pointer-events-none absolute rounded-full bg-indigo-500/25 dark:bg-indigo-400/25"
                  style={{
                    left: ripple.x,
                    top: ripple.y,
                    width: ripple.size,
                    height: ripple.size,
                  }}
                />
              )}

              {signingIn && isAndroid ? (
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent dark:border-indigo-400 dark:border-t-transparent"
                />
              ) : (
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              <span>
                {signingIn
                  ? isAndroid
                    ? "Signing in..."
                    : "Connecting..."
                  : "Continue with Google"}
              </span>
            </button>

            <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
              Your tasks are isolated per user ID in Cloud Firestore with strict
              owner-only security rules.
            </p>
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl text-center text-xs text-slate-400 dark:text-slate-500">
        FocusFlow · Built for personal productivity within Firebase free-tier limits
      </footer>
    </div>
  );
}
