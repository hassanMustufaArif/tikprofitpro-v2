import { useMemo } from "react";
import { usePlan } from "@/hooks/usePlan";
import { readServerConfig, type ServerConfig } from "@/lib/serverConfig";

/**
 * Features, limits and prices for the UI. `fresh` (e.g. the latest /products response) wins over /me;
 * both fall back to legacy response fields, then VITE_ flags and defaults while an older API is deployed.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useServerConfig(fresh?: any): ServerConfig {
  // Tests mock usePlan with a partial object; treat missing fields as "no /me yet".
  const me = (usePlan() as { serverMe?: Record<string, unknown> | null } | undefined)?.serverMe ?? null;
  return useMemo(() => readServerConfig(fresh, me), [fresh, me]);
}
