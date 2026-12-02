/**
 * Feature flags, plan limits and prices the API sends with /me and every product list
 * (remediation contract 2026-12-03). The server is the source of truth; the build-time VITE_ flags
 * and the constants below are only a fallback while an older API (without these fields) is deployed.
 */
import { CREATORS_V2 as ENV_CREATORS_V2, FREE_BLUR as ENV_FREE_BLUR } from "@/lib/flags";

export type Features = { free_blur: boolean; creators_v2: boolean; unlock_offer: boolean };
export type Limits = { free_limit: number; gmv_visible: number };
export type UnlockOffer = { enabled: boolean; price_label: string | null; pack_size: number | null } | null;
export type Offers = { unlock: UnlockOffer; pro_price_label: string };
export type ServerConfig = { features: Features; limits: Limits; offers: Offers };

export const DEFAULT_LIMITS: Limits = { free_limit: 10, gmv_visible: 3 };
export const DEFAULT_PRO_PRICE_LABEL = "$39/mo";

type Src = Record<string, unknown> | null | undefined;

const obj = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;

const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);

const posInt = (v: unknown): number | undefined => {
  const n = Number(v);
  return v != null && v !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
};

const label = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** First defined value across sources, in priority order. */
function first<T>(sources: Src[], pick: (s: Record<string, unknown>) => T | undefined): T | undefined {
  for (const s of sources) {
    const o = obj(s);
    if (!o) continue;
    const v = pick(o);
    if (v !== undefined) return v;
  }
  return undefined;
}

/**
 * Merge config from API responses (earlier sources win: pass the freshest first, e.g. the list
 * response, then /me). Missing fields fall back to legacy response fields, then VITE flags, then defaults.
 */
export function readServerConfig(...sources: Src[]): ServerConfig {
  const freeBlur = first(sources, (s) => bool(obj(s.features)?.free_blur))
    // pre-contract API: the free list response carried `free_blur: true` when the blur was on
    ?? first(sources, (s) => (s.free_blur === true ? true : undefined))
    ?? ENV_FREE_BLUR;
  const creatorsV2 = first(sources, (s) => bool(obj(s.features)?.creators_v2)) ?? ENV_CREATORS_V2;

  const unlock: UnlockOffer = first(sources, (s) => {
    const offers = obj(s.offers);
    if (!offers || !("unlock" in offers)) return undefined;
    const u = obj(offers.unlock);
    if (!u) return null;
    return {
      enabled: u.enabled === true,
      price_label: label(u.price_label) ?? null,
      pack_size: posInt(u.pack_size) ?? null,
    };
  }) ?? null;

  const unlockOffer = first(sources, (s) => bool(obj(s.features)?.unlock_offer)) ?? (unlock ? unlock.enabled : freeBlur);

  return {
    features: { free_blur: freeBlur, creators_v2: creatorsV2, unlock_offer: unlockOffer },
    limits: {
      free_limit: first(sources, (s) => posInt(obj(s.limits)?.free_limit))
        // pre-contract free list response: `limit` was FREE_PRODUCT_LIMIT
        ?? first(sources, (s) => (s.plan === "free" ? posInt(s.limit) || undefined : undefined))
        ?? DEFAULT_LIMITS.free_limit,
      gmv_visible: first(sources, (s) => posInt(obj(s.limits)?.gmv_visible))
        ?? first(sources, (s) => posInt(s.gmv_visible))
        ?? DEFAULT_LIMITS.gmv_visible,
    },
    offers: {
      unlock,
      pro_price_label: first(sources, (s) => label(obj(s.offers)?.pro_price_label)) ?? DEFAULT_PRO_PRICE_LABEL,
    },
  };
}
