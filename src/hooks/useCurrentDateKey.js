"use client";

import { useEffect, useState } from "react";
import { DEFAULT_TIMEZONE, getDateKeyInTimezone } from "@/utils/date";

/**
 * Returns the live YYYY-MM-DD key for `timeZone` and updates automatically
 * when midnight passes or when returning to the app from background.
 */
export function useCurrentDateKey(timeZone = DEFAULT_TIMEZONE) {
  const [tracked, setTracked] = useState(() => ({
    timeZone,
    dateKey: getDateKeyInTimezone(new Date(), timeZone),
  }));

  const currentComputed = getDateKeyInTimezone(new Date(), timeZone);
  const activeKey =
    tracked.timeZone === timeZone ? tracked.dateKey : currentComputed;

  useEffect(() => {
    const syncDateKey = () => {
      const nextKey = getDateKeyInTimezone(new Date(), timeZone);
      setTracked((prev) =>
        prev.timeZone === timeZone && prev.dateKey === nextKey
          ? prev
          : { timeZone, dateKey: nextKey }
      );
    };

    // Check every 30s so midnight transitions reflect promptly even if left open
    const intervalId = setInterval(syncDateKey, 30000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncDateKey();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", syncDateKey);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", syncDateKey);
    };
  }, [timeZone]);

  return activeKey;
}
