"use client";

import { useEffect, useRef, useState } from "react";

const PULL_THRESHOLD_PX = 52;
const MAX_PULL_PX = 84;
const REFRESH_SAFETY_TIMEOUT_MS = 2000;

function getDocumentScrollTop() {
  if (typeof window === "undefined") return 0;
  return (
    window.scrollY ||
    document.documentElement?.scrollTop ||
    document.body?.scrollTop ||
    0
  );
}

function hasScrolledNestedContainer(target) {
  let node = target instanceof Element ? target : null;
  while (
    node &&
    node !== document.body &&
    node !== document.documentElement
  ) {
    if (node.scrollTop > 0 && node.scrollHeight > node.clientHeight) {
      const style = window.getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY)) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Document-level Android pull-to-refresh gesture compatible with fixed bottom
 * navigation and empty, short, or long page content.
 *
 * Listeners attach to `document` (`window.scrollY <= 1`) so downward drags
 * lock cleanly before browser touch slop, while upward content scrolling stays
 * completely native.
 */
export function usePullToRefresh({
  enabled = false,
  disabled = false,
  onRefresh,
}) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const onRefreshRef = useRef(onRefresh);
  const disabledRef = useRef(disabled);
  const refreshingRef = useRef(false);
  const pullDistRef = useRef(0);
  const touchRef = useRef({
    eligible: false,
    direction: null, // null | "pull" | "scroll"
    startX: 0,
    startY: 0,
  });

  useEffect(() => {
    onRefreshRef.current = onRefresh;
    disabledRef.current = disabled;
  }, [onRefresh, disabled]);

  useEffect(() => {
    if (!enabled || typeof document === "undefined") return;

    const resetGesture = () => {
      touchRef.current.eligible = false;
      touchRef.current.direction = null;
      pullDistRef.current = 0;
      setPullDistance(0);
    };

    const handleTouchStart = (e) => {
      if (
        disabledRef.current ||
        refreshingRef.current ||
        e.touches.length !== 1 ||
        getDocumentScrollTop() > 1
      ) {
        touchRef.current.eligible = false;
        touchRef.current.direction = null;
        return;
      }

      const target = e.target;
      if (
        target instanceof Element &&
        (target.closest(
          '[role="dialog"], textarea, select, input, [contenteditable="true"], [data-no-ptr="true"]'
        ) ||
          hasScrolledNestedContainer(target))
      ) {
        touchRef.current.eligible = false;
        touchRef.current.direction = null;
        return;
      }

      const touch = e.touches[0];
      touchRef.current = {
        eligible: true,
        direction: null,
        startX: touch.clientX,
        startY: touch.clientY,
      };
    };

    const handleTouchMove = (e) => {
      const tState = touchRef.current;
      if (!tState.eligible || refreshingRef.current) return;

      if (e.touches.length !== 1) {
        resetGesture();
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - tState.startX;
      const dy = touch.clientY - tState.startY;

      if (!tState.direction) {
        if (getDocumentScrollTop() > 1 || dy < -2) {
          tState.direction = "scroll";
          tState.eligible = false;
          return;
        }
        if (Math.abs(dx) < 3 && Math.abs(dy) < 3) {
          return;
        }
        if (dy > 3 && Math.abs(dy) >= Math.abs(dx)) {
          tState.direction = "pull";
        } else {
          tState.direction = "scroll";
          tState.eligible = false;
          return;
        }
      }

      if (tState.direction !== "pull") return;

      if (dy <= 0 || getDocumentScrollTop() > 1) {
        pullDistRef.current = 0;
        setPullDistance(0);
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = Math.min(MAX_PULL_PX, Math.round(dy * 0.45));
      pullDistRef.current = damped;
      setPullDistance(damped);
    };

    const handleTouchEndOrCancel = async (e) => {
      const tState = touchRef.current;
      const wasPulling = tState.direction === "pull";
      const distance = pullDistRef.current;

      tState.eligible = false;
      tState.direction = null;

      if (
        e.type === "touchcancel" ||
        !wasPulling ||
        distance < PULL_THRESHOLD_PX ||
        refreshingRef.current
      ) {
        pullDistRef.current = 0;
        setPullDistance(0);
        return;
      }

      refreshingRef.current = true;
      setIsRefreshing(true);
      pullDistRef.current = 48;
      setPullDistance(48);

      try {
        const work = onRefreshRef.current
          ? Promise.resolve(onRefreshRef.current())
          : Promise.resolve();
        await Promise.race([
          work,
          new Promise((resolve) =>
            setTimeout(resolve, REFRESH_SAFETY_TIMEOUT_MS)
          ),
        ]);
      } finally {
        refreshingRef.current = false;
        setIsRefreshing(false);
        pullDistRef.current = 0;
        setPullDistance(0);
      }
    };

    document.addEventListener("touchstart", handleTouchStart, { passive: true });
    document.addEventListener("touchmove", handleTouchMove, { passive: false });
    document.addEventListener("touchend", handleTouchEndOrCancel, {
      passive: true,
    });
    document.addEventListener("touchcancel", handleTouchEndOrCancel, {
      passive: true,
    });

    return () => {
      document.removeEventListener("touchstart", handleTouchStart);
      document.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("touchend", handleTouchEndOrCancel);
      document.removeEventListener("touchcancel", handleTouchEndOrCancel);
    };
  }, [enabled]);

  return {
    pullDistance,
    isPulling: pullDistance > 0,
    isRefreshing,
    threshold: PULL_THRESHOLD_PX,
  };
}
