// src/lib/track.ts
// 1) In src/lib/api.ts add this line inside the `api` object:
//      track: (data: object) => apiFetch("/track", { method: "POST", body: JSON.stringify(data) }),
// 2) Call setTrackUser(email) when auth state changes (null on sign out).
// 3) Call usePageTracking() once inside a component rendered under <BrowserRouter>.
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { api } from "@/lib/api";

const KEY = "tpp_anon_id";
let currentEmail: string | null = null;

function anonId(): string {
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}

export function setTrackUser(email: string | null) {
  currentEmail = email ? email.toLowerCase() : null;
}

export function track(event: string, props: Record<string, unknown> = {}) {
  (api as any)
    .track({ anon_id: anonId(), event, user_email: currentEmail, path: window.location.pathname, props })
    .catch(() => {});
}

export function usePageTracking() {
  const { pathname } = useLocation();
  useEffect(() => {
    track("page_view");
  }, [pathname]);
}
