// Journey tracking (POST /track). The server derives who the user is from the bearer token, so the
// client never sends user_email. Payment and checkout events are recorded server-side only (webhooks):
// the API rejects them from clients, so they are dropped here before any request goes out.
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { api } from "@/lib/api";

const KEY = "tpp_anon_id";

function anonId(): string {
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}

/** Event names only the server may record. */
export const isServerOnlyEvent = (event: string) => event === "payment_success" || event.startsWith("checkout_");

export function track(event: string, props: Record<string, unknown> = {}) {
  if (isServerOnlyEvent(event)) return;
  try {
    api.track({ anon_id: anonId(), event, path: window.location.pathname, props }).catch(() => {});
  } catch { /* tracking never breaks the page */ }
}

export function usePageTracking() {
  const { pathname } = useLocation();
  useEffect(() => {
    track("page_view");
  }, [pathname]);
}
