import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { render, cleanup, allByText, buttonsNamed, waitFor } from "./miniRender";

// FastMoss-style rows: 1-day window, v1 stage names as stored in the DB.
const PHASES = ["hot", "rising", "watch", "pass"];
const make = (n: number) => Array.from({ length: n }, (_, i) => ({
  id: `id${i}`, product_name: `Test product ${i}`, category: "Beauty", tiktok_price: 95,
  window_days: 1, data_end_date: "2026-11-10", revenue_window: 222490, gmv_7d: 1557430,
  units_window: 2342, units_sold_7d: 16394, growth_source: "fastmoss", gmv_growth_pct: 12,
  trend_phase: PHASES[i % 4], virality_score: 70 - (i % 40), launch_date: "2024-11-13", thumbnail_url: "",
}));
let products = make(250);
let sendTotal = true;
const planState = { plan: "pro", isFree: false, isPaid: true, isLoading: false, label: "Pro" };

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/usePlan", () => ({ usePlan: () => planState }));
const getProducts = vi.fn(async (p?: Record<string, string>) => {
  const off = Number(p?.offset ?? 0);
  const lim = Number(p?.limit ?? 20);
  return { plan: "pro", products: products.slice(off, off + lim), ...(sendTotal ? { total_available: products.length } : {}) };
});
const getStats = vi.fn(async () => ({ stats: { total_products: products.length } }));
const getShops = vi.fn(async () => { throw new (await import("@/lib/api")).ApiError("Too many requests, try again in a minute.", { status: 429, kind: "rate_limit" }); });
const getCreators = vi.fn(async () => ({ creators: [] }));
vi.mock("@/lib/api", async (orig) => {
  const real: any = await orig();
  return { ...real, api: {
    getProducts: (p: any) => getProducts(p),
    getStats: () => getStats(),
    getCredits: async () => ({}),
    getShops: () => getShops(),
    getCreators: () => getCreators(),
  } };
});

import Products from "@/pages/Products";

const mount = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Products /></MemoryRouter></QueryClientProvider>);
const text = () => document.body.textContent ?? "";
const click = (el: Element | undefined) => act(() => { (el as HTMLElement).click(); });

afterEach(() => {
  cleanup(); getProducts.mockClear(); getStats.mockClear(); getShops.mockClear(); getCreators.mockClear();
  sendTotal = true; Object.assign(planState, { isLoading: false });
});

describe("Products page", () => {
  it("labels 1-day data honestly and offers the stored stages", async () => {
    products = make(250);
    mount();
    await waitFor(() => expect(allByText("Revenue 1d").length).toBeGreaterThan(0));
    expect(allByText("Units 1d").length).toBeGreaterThan(0);
    expect(allByText("Revenue 7d").length).toBe(0);
    // stage chips come from the data: hot→Emerging, pass→Saturated
    for (const l of ["Emerging", "Rising", "Watch", "Saturated"]) expect(buttonsNamed(l).length).toBeGreaterThan(0);
    expect(buttonsNamed("Peaking").length).toBe(0);
    expect(allByText("$222.5K").length).toBeGreaterThan(0);   // real 1-day revenue, not $1.56M (x7)
  });

  it("fetches one 25-row page, reads the total from total_available, never waits on /stats", async () => {
    products = make(250);
    mount();
    await waitFor(() => expect(text()).toContain("1–25 of 250"));
    expect(getProducts).toHaveBeenCalledTimes(1);
    expect(getProducts).toHaveBeenCalledWith({ limit: "25", offset: "0" });
    expect(getStats).not.toHaveBeenCalled();
    // windowed pager: 1 2 … 10, not ten buttons
    expect(buttonsNamed("1").length).toBe(1);
    expect(buttonsNamed("10").length).toBe(1);
    expect(buttonsNamed("5").length).toBe(0);
    await click(document.querySelector('[aria-label="Next page"]')!);
    await waitFor(() => expect(text()).toContain("26–50 of 250"));
    expect(getProducts).toHaveBeenLastCalledWith({ limit: "25", offset: "25" });
    await waitFor(() => expect(allByText("Test product 25").length).toBeGreaterThan(0));
  });

  it("sends the stage filter to the server", async () => {
    products = make(250);
    mount();
    await waitFor(() => expect(buttonsNamed("Rising").length).toBeGreaterThan(0));
    await click(buttonsNamed("Rising")[0]);
    await waitFor(() => expect(getProducts).toHaveBeenLastCalledWith({ limit: "25", offset: "0", trend_phase: "rising" }));
  });

  it("pages on without total_available (older API)", async () => {
    products = make(60);
    sendTotal = false;
    mount();
    await waitFor(() => expect(text()).toContain("25+"));
    const next = document.querySelector('[aria-label="Next page"]') as HTMLButtonElement;
    expect(next.disabled).toBe(false);
    await click(next);
    await click(document.querySelector('[aria-label="Next page"]')!);
    await waitFor(() => expect(text()).toContain("51–60 of 60"));
    expect((document.querySelector('[aria-label="Next page"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it("does not wait for /me before fetching products", async () => {
    products = make(30);
    Object.assign(planState, { isLoading: true });
    mount();
    await waitFor(() => expect(getProducts).toHaveBeenCalled());
  });

  it("loads shops and creators only when their tab opens", async () => {
    products = make(30);
    mount();
    await waitFor(() => expect(getProducts).toHaveBeenCalled());
    expect(getShops).not.toHaveBeenCalled();
    expect(getCreators).not.toHaveBeenCalled();
    await click(Array.from(document.querySelectorAll("button")).find(b => b.textContent?.startsWith("New shops")));
    await waitFor(() => expect(getShops).toHaveBeenCalled());
    await waitFor(() => expect(text()).toContain("Too many requests"));
    expect(getCreators).not.toHaveBeenCalled();
  });
});
