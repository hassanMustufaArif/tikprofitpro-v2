/* Remediation 2026-12-03: daily quota 429, /track hardening, server-sent features with fallbacks. */
import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}));
const env = vi.hoisted(() => ({ FREE_BLUR: false, CREATORS_V2: true }));
vi.mock("@/lib/flags", () => env);

import { api, ApiError, dailyLimitMessage } from "@/lib/api";
import { track, isServerOnlyEvent } from "@/lib/track";
import { readServerConfig, DEFAULT_LIMITS, DEFAULT_PRO_PRICE_LABEL } from "@/lib/serverConfig";

const reply = (status: number, body: unknown) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

const fail = async (call: () => Promise<unknown>): Promise<ApiError> => {
  try { await call(); } catch (e) { return e as ApiError; }
  throw new Error("expected failure");
};

afterEach(() => vi.restoreAllMocks());

describe("daily quota (429 daily_limit)", () => {
  it("maps the contract body to a friendly message with the limit", async () => {
    reply(429, { detail: "daily_limit", limit: 200, resets_at: "2026-12-04T00:00:00Z" });
    const e = await fail(() => api.getCreators());
    expect(e.kind).toBe("rate_limit");
    expect(e.code).toBe("daily_limit");
    expect(e.message).toMatch(/^You've reached today's limit of 200 creator lookups\. It resets /);
    expect(e.detail).toEqual({ limit: 200, resets_at: "2026-12-04T00:00:00Z" });
  });

  it("also reads it nested in detail (FastAPI HTTPException)", async () => {
    reply(429, { detail: { detail: "daily_limit", limit: 50, resets_at: "bad" } });
    const e = await fail(() => api.getProductCreators("p1"));
    expect(e.code).toBe("daily_limit");
    expect(e.message).toBe("You've reached today's limit of 50 creator lookups. It resets tomorrow.");
  });

  it("keeps the plain rate-limit message for other 429s", async () => {
    reply(429, { detail: "Rate limit exceeded: 60 per 1 minute" });
    const e = await fail(() => api.getCreators());
    expect(e.code).toBeUndefined();
    expect(e.message).toBe("Too many requests, try again in a minute.");
    expect(dailyLimitMessage(undefined, undefined)).toBe("You've reached today's creator lookup limit. It resets tomorrow.");
  });
});

describe("/track", () => {
  it("never sends user_email, and drops server-only events", async () => {
    const f = reply(200, { ok: true });
    track("product_view", { id: "x" });
    track("payment_success");
    track("checkout_started");
    await new Promise((r) => setTimeout(r, 0));
    expect(f).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String((f.mock.calls[0][1] as RequestInit).body));
    expect(body.event).toBe("product_view");
    expect(body).not.toHaveProperty("user_email");
    expect(isServerOnlyEvent("checkout_success")).toBe(true);
    expect(isServerOnlyEvent("upgrade_click")).toBe(false);
  });
});

describe("server config", () => {
  it("reads features, limits and offers from the API", () => {
    const c = readServerConfig({
      features: { free_blur: true, creators_v2: false },
      limits: { free_limit: 12, gmv_visible: 4 },
      offers: { unlock: { enabled: true, price_label: "$2", pack_size: 3 }, pro_price_label: "$49/mo" },
    });
    expect(c.features).toEqual({ free_blur: true, creators_v2: false, unlock_offer: true });
    expect(c.limits).toEqual({ free_limit: 12, gmv_visible: 4 });
    expect(c.offers).toEqual({ unlock: { enabled: true, price_label: "$2", pack_size: 3 }, pro_price_label: "$49/mo" });
  });

  it("falls back to legacy fields, then VITE flags, then defaults (old API still deployed)", () => {
    const none = readServerConfig(undefined, null);
    expect(none.features.free_blur).toBe(false);          // VITE_FREE_BLUR (mocked off)
    expect(none.features.creators_v2).toBe(true);         // VITE_CREATORS_V2 (mocked on)
    expect(none.limits).toEqual(DEFAULT_LIMITS);
    expect(none.offers.pro_price_label).toBe(DEFAULT_PRO_PRICE_LABEL);
    // pre-contract free list response
    const legacy = readServerConfig({ plan: "free", limit: 10, gmv_visible: 3, free_blur: true });
    expect(legacy.features.free_blur).toBe(true);
    expect(legacy.limits).toEqual({ free_limit: 10, gmv_visible: 3 });
  });

  it("earlier sources win, and an explicit server 'off' beats the VITE flag", () => {
    const c = readServerConfig({ features: { creators_v2: false } }, { features: { creators_v2: true, free_blur: true } });
    expect(c.features.creators_v2).toBe(false);
    expect(c.features.free_blur).toBe(true);
  });
});

describe("lib/format", async () => {
  const { fmtNum, fmtUsd, fmtPct, fmtCount, leafCategory, bandFloor } = await import("@/lib/format");
  it("formats numbers like before the consolidation", () => {
    expect(fmtNum(0)).toBe("—");
    expect(fmtNum(null)).toBe("—");
    expect(fmtNum(2342)).toBe("2.3K");
    expect(fmtUsd(222490)).toBe("$222.5K");
    expect(fmtUsd(2_150_000)).toBe("$2.15M");
    expect(fmtPct(12)).toBe("+12.0%");
    expect(fmtPct(-140)).toBe("-140%");
    expect(fmtCount(48_400)).toBe("48K");
    expect(leafCategory("Home > Kitchen > Knives")).toBe("Knives");
  });
  it("reads score bands", () => {
    expect(bandFloor("80+")).toBe(80);
    expect(bandFloor("65-79")).toBe(65);
    expect(bandFloor("<50")).toBe(0);
    expect(bandFloor(null)).toBeNull();
  });
});
