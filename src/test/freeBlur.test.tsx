import { describe, it, expect, vi, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { render, cleanup, allByText, waitFor } from "./miniRender";

// What the API sends a Free user with FREE_BLUR_ENABLED: real revenue on the top 3, nothing after that.
const rows = Array.from({ length: 10 }, (_, i) => i < 3
  ? { id: `id${i}`, product_name: `Visible ${i}`, category: "Home", tiktok_price: 40, window_days: 1,
      revenue_window: 12345 + i, gmv_7d: 86415, units_window: 300, gmv_growth_pct: 12, virality_score: 99 - i, gmv_locked: false }
  : { id: `id${i}`, product_name: `Locked ${i}`, category: "Home", tiktok_price: 40, window_days: 1,
      revenue_window: null, gmv_7d: null, units_window: null, gmv_growth_pct: 9, virality_score: 99 - i,
      gmv_locked: true, gmv_bucket: "$5K+" });

vi.mock("@/lib/flags", () => ({ FREE_BLUR: true, CREATORS_V2: true }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/usePlan", () => ({ usePlan: () => ({ plan: "free", isFree: true, isPaid: false, isLoading: false, label: "Free" }) }));
vi.mock("@/lib/api", async (orig) => {
  const real: any = await orig();
  return { ...real, api: {
    getProducts: async () => ({ plan: "free", products: rows }),
    getStats: async () => ({ stats: { total_products: 200 } }),
    getCredits: async () => ({}),
    getShops: async () => ({ shops: [] }),
    getCreators: async () => ({ creators: [] }),
  } };
});

import Products from "@/pages/Products";

afterEach(() => cleanup());

describe("Free blur", () => {
  it("shows revenue on the top 3, blurs the rest, and shows the total behind the cap", async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Products /></MemoryRouter></QueryClientProvider>);
    await waitFor(() => expect(allByText("Visible 0").length).toBeGreaterThan(0));
    expect(allByText("$12.3K").length).toBeGreaterThan(0);            // top row: real revenue
    expect(allByText("Locked").length).toBeGreaterThanOrEqual(7);     // sr-only label on each blurred cell
    await waitFor(() => expect(document.body.textContent).toContain("You're seeing 10 of 200 products"));
    expect(document.body.textContent).toContain("See all 200");
  });
});
