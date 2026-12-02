import { useQuery } from "@tanstack/react-query";
import { api, isApiError } from "@/lib/api";

// No retry on rate limits (incl. the daily creator quota): retrying only burns more of the quota.
const retryUnlessLimited = (count: number, err: unknown) => count < 1 && !(isApiError(err) && err.kind === "rate_limit");

/** The "New shops" tab. Loads only when `enabled` (its tab is open); keyed by plan so an upgrade refetches. */
export function useShops(plan: string, enabled: boolean) {
  return useQuery({
    queryKey: ["shops", plan],
    enabled,
    retry: retryUnlessLimited,
    queryFn: () => api.getShops({ limit: "50", sort_by: "gmv_total" }),
  });
}

/** The "Creators" tab. Same rules as useShops. */
export function useCreators(plan: string, enabled: boolean) {
  return useQuery({
    queryKey: ["creators", plan],
    enabled,
    retry: retryUnlessLimited,
    queryFn: () => api.getCreators(),
  });
}
