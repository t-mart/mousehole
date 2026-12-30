import { useEffect } from "react";

import { apiUrl } from "#frontend/lib/api-url.ts";

import { useConfigActions } from "./config";
import { useStateActions } from "./state";

/**
 * Subscribes to the server's SSE stream for as long as it's mounted. The signal
 * is contentless, so every message just invalidates the state query — GET /state
 * stays the single source of truth. The browser's EventSource handles
 * reconnection on its own; we also invalidate on `open` so a reconnect re-pulls
 * and catches any signal missed while disconnected.
 * After a disconnect, the next open also refreshes the config query.
 *
 * Mount this only when authenticated (it lives in the dashboard). /events 401s
 * when logged out, and the browser's reconnect attempts on that failure turn
 * into a request storm that also re-pulls /state — so opening it before login is
 * actively harmful, not just wasteful.
 */
export function useServerEvents() {
  const { invalidate } = useStateActions();
  const { invalidate: invalidateConfig } = useConfigActions();

  useEffect(() => {
    const eventSource = new EventSource(apiUrl("events"));
    let disconnected = false;
    const handleOpen = () => {
      void invalidate();
      if (disconnected) void invalidateConfig();
      disconnected = false;
    };
    const handleError = () => {
      disconnected = true;
    };
    const handleMessage = () => void invalidate();
    eventSource.addEventListener("open", handleOpen);
    eventSource.addEventListener("error", handleError);
    eventSource.addEventListener("message", handleMessage);

    return () => {
      eventSource.removeEventListener("open", handleOpen);
      eventSource.removeEventListener("error", handleError);
      eventSource.removeEventListener("message", handleMessage);
      eventSource.close();
    };
  }, [invalidate, invalidateConfig]);
}
