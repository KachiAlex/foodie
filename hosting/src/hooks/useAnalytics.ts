import { useCallback } from "react";

interface AnalyticsPayload {
  [key: string]: unknown;
}

export function useAnalytics() {
  const track = useCallback((event: string, payload: AnalyticsPayload = {}) => {
    if (typeof window === "undefined") return;
    try {
      const body = JSON.stringify({
        event,
        path: (payload.path as string) ?? window.location.pathname,
        referrer: document.referrer || undefined,
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
      } else {
        fetch("/api/track", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true });
      }
    } catch {
      // analytics must never break the app
    }
  }, []);

  return { track };
}
