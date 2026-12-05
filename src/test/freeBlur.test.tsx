import { describe, it, expect, vi, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { render, cleanup, allByText, waitFor } from "./miniRender";

// What the API sends a Free user with the blur on (remediation contract): real revenue on the top 3;
// after that only allow-listed columns, a coarse gmv_bucket and a score band (virality_score null).
const BANDS = ["80+", "65-79", "50-64", "<50"];
const rows = Array.from({ length: 10 }, (_, i) => i < 3
  ? { id: `00000000-0000-0000-0000-00000000000${i}`, product_name: `Visible ${i}`, category: "Home", tiktok_price: 40, window_days: 1,
      revenue_window: 12345 + i, gmv_7d: 86415, units_window: 300, gmv_growth_pct: 12, virality_score: 99 - i,
      virality_band: "80+", gmv_locked: false }
  : { id: `00000000-0000-0000-0000-00000000000${i}`, product_name: `Locked ${i}`, category: "Home", tiktok_price: 40, window_days: 1,
      revenue_window: null, gmv_7d: null, units_window: null, gmv_growth_pct: 9, virality_score: null,
      virality_band: BANDS[i % 4], gmv_locked: true, gmv_bucket: i === 9 ? null : "$5K+" });

let response: Record<string, unknown> = {};
vi.mock("@/lib/flags", () => ({ FREE_BLUR: false, CREATORS_V2: false }));   // server fields must win
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/usePlan", () => ({ usePlan: () => ({ plan: "free", isFree: true, isPaid: false, isLoading: false, label: "Free" }) }));
vi.mock("@/lib/api", async (orig) => {
  const real: any = await orig();
  return { ...real, api: {
    getProducts: async () => response,
    getCredits: async () => ({}),
    getShops: async () => ({ shops: [] }),
    getCreators: async () => ({ creators: [] }),
  } };
});

import Products from "@/pages/Products";

const mount = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Products /></MemoryRouter></QueryClientProvider>);
const text = () => document.body.textContent ?? "";
afterEach(() => cleanup());

describe("Free blur", () => {
  it("shows revenue on the top 3; locked rows show the bucket and score band, never invented numbers", async () => {
    response = {
      plan: "free", products: rows, total_available: 10, catalogue_total: 200,
      features: { free_blur: true, creators_v2: true }, limits: { free_limit: 10, gmv_visible: 3 },
      offers: { unlock: null, pro_price_label: "$49/mo" },
    };
    mount();
    await waitFor(() => expect(allByText("Visible 0").length).toBeGreaterThan(0));
    expect(allByText("$12.3K").length).toBeGreaterThan(0);            // top row: real revenue
    expect(allByText("Locked").length).toBeGreaterThanOrEqual(14);    // sr-only label on revenue + units of 7 rows
    expect(allByText("$5K+").length).toBeGreaterThanOrEqual(6);       // real bucket shown, not blurred fake
    for (const b of ["65-79", "50-64", "<50"]) expect(allByText(b).length).toBeGreaterThan(0);
    // old placeholders are gone: no fake revenue, no "820" on every row
    for (const fake of ["820", "$48.2K", "$103K", "$1.2K"]) expect(text()).not.toContain(fake);
    await waitFor(() => expect(text()).toContain("You're seeing 10 of 200 products"));
    expect(text()).toContain("See all 200");
    expect(text()).toContain("Upgrade to search");
  });

  it("falls back to the legacy free_blur field and default limits on an older API", async () => {
    response = { plan: "free", products: rows, total_available: 200, gmv_visible: 3, free_blur: true, limit: 10 };
    mount();
    await waitFor(() => expect(text()).toContain("You're seeing 10 of 200 products"));
  });

  it("uses the server's Pro price and free limit in upgrade prompts", async () => {
    response = {
      plan: "free", products: rows.slice(0, 3), total_available: 3,
      features: { free_blur: false, creators_v2: false }, limits: { free_limit: 12, gmv_visible: 3 },
      offers: { unlock: null, pro_price_label: "$49/mo" },
    };
    mount();
    await waitFor(() => expect(text()).toContain("The Free plan shows the top 12 products."));
    expect(text()).toContain("Upgrade to Pro · $49/mo");
    expect(text()).not.toContain("$39/mo");
  });
});
