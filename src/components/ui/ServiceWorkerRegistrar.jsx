"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

export default function ServiceWorkerRegistrar() {
  const [waitingWorker, setWaitingWorker] = useState(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV !== "production"
    ) {
      return;
    }

    let refreshing = false;
    const handleControllerChange = () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange
    );

    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        registration.update().catch(() => {});
        if (registration.waiting) {
          setWaitingWorker(registration.waiting);
        }
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setWaitingWorker(installing);
            }
          });
        });
      })
      .catch(() => {
        // Service worker registration failed (e.g. insecure origin other than localhost)
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        navigator.serviceWorker
          .getRegistration("/sw.js")
          .then((reg) => reg?.update().catch(() => {}))
          .catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange
      );
    };
  }, []);

  if (!waitingWorker) return null;

  return (
    <div className="fixed bottom-36 right-4 z-50 flex items-center gap-3 rounded-xl border border-indigo-500/30 bg-white px-4 py-2.5 text-xs shadow-lg dark:bg-[#1c2029] sm:bottom-5">
      <span className="font-medium text-slate-800 dark:text-slate-100">
        A new version of FocusFlow is ready.
      </span>
      <button
        type="button"
        onClick={() => waitingWorker.postMessage({ type: "SKIP_WAITING" })}
        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white transition hover:bg-indigo-700"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Update
      </button>
    </div>
  );
}
