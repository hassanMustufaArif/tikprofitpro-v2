/* eslint-disable @typescript-eslint/no-explicit-any -- vi.mock factories and the real api module are untyped here */
import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { render, cleanup, allByText, waitFor } from "./miniRender";
import { productPageParams, sortParams, SORT_PARAM } from "@/lib/productPaging";

/* Server-side sort / launch filter (API 2026-12-03): /products ?sort=&dir=&launched_within=. */

const make = (n: number) => Array.from({ length: n }, (_, i) => ({
  id: `id${i}`, product_name: `Test product ${i}`, category: "Beauty", tiktok_price: 95,
  window_days: 1, data_end_date: "2026-11-10", revenue_window: 1000 + i, gmv_7d: 7000 + i,
  units_window: 20, gmv_growth_pct: i, trend_phase: "rising", virality_score: 70 - (i % 40),
  launch_date: i % 2 ? null : "2020-01-01", thumbnail_url: "",
}));
let products = make(250);
let respPlan = "pro";
const planState = { plan: "pro", isFree: false, isPaid: true, isLoading: false, label: "Pro" };

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/usePlan", () => ({ usePlan: () => planState }));
const getProducts = vi.fn(async (p?: Record<string, string>) => {
  const off = Number(p?.offset ?? 0);
  const lim = Number(p?.limit ?? 20);
  // An old API: ignores sort / dir / launched_within and returns its default order.
  if (respPlan === "free") return { plan: "free", products: products.slice(0, 10), total_available: 10 };
  return { plan: "pro", products: products.slice(off, off + lim), total_available: products.length };
});
vi.mock("@/lib/api", async (orig) => {
  const real: any = await orig();
  return { ...real, api: {
    ...real.api,
    getProducts: (p: any) => getProducts(p),
    getStats: async () => ({ stats: { total_products: products.length } }),
    getCredits: async () => ({}),
    getShops: async () => ({ shops: [] }),
    getCreators: async () => ({ creators: [] }),
  } };
});

import Products from "@/pages/Products";

let qc: QueryClient;
const mount = () => {
  qc = new QueryClient();
  return render(<QueryClientProvider client={qc}><MemoryRouter><Products /></MemoryRouter></QueryClientProvider>);
};
const text = () => document.body.textContent ?? "";
const click = (el: Element | null | undefined) => act(() => { (el as HTMLElement).click(); });
const select = (label: string, value: string) => act(() => {
  const el = document.querySelector(`select[aria-label="${label}"]`) as HTMLSelectElement
    ?? Array.from(document.querySelectorAll("label")).find(l => l.textContent?.includes(label))?.querySelector("select");
  el.value = value;
  el.dispatchEvent(new Event("change", { bubbles: true }));
});
const listKeys = () => qc.getQueryCache().getAll().map(q => q.queryKey).filter(k => k[0] === "products-list");
const lastCall = () => getProducts.mock.calls[getProducts.mock.calls.length - 1][0];

afterEach(() => {
  cleanup(); getProducts.mockClear(); respPlan = "pro";
  Object.assign(planState, { plan: "pro", isFree: false, isPaid: true });
});

describe("sort params", () => {
  it("maps UI sorts to the server whitelist", () => {
    expect(SORT_PARAM).toEqual({ virality: "virality_score", gmv: "gmv_7d", growth: "growth", launched: "launch_date" });
  });
  it("default order sends nothing; other sorts send sort+dir; launched_within when set", () => {
    expect(productPageParams({ page: 1 })).toEqual({ limit: "25", offset: "0" });
    expect(productPageParams({ page: 1, sort: "virality_score", dir: "desc" })).toEqual({ limit: "25", offset: "0" });
    expect(productPageParams({ page: 2, sort: "virality_score", dir: "asc" }))
      .toEqual({ limit: "25", offset: "25", sort: "virality_score", dir: "asc" });
    expect(productPageParams({ page: 1, sort: "growth", dir: "desc", launchedWithin: 30, stage: "rising" }))
      .toEqual({ limit: "25", offset: "0", trend_phase: "rising", sort: "growth", dir: "desc", launched_within: "30" });
    expect(sortParams({ sort: null, launchedWithin: null })).toEqual({});
  });
  it("search forwards sort params in the URL", async () => {
    const { api } = await vi.importActual<any>("@/lib/api");
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ products: [] }), { status: 200 }));
    await api.searchProducts("mug", 25, 0, { sort: "launch_date", dir: "asc", launched_within: "7" });
    const url = String(f.mock.calls[0][0]);
    expect(url).toContain("q=mug");
    expect(url).toContain("sort=launch_date");
    expect(url).toContain("dir=asc");
    expect(url).toContain("launched_within=7");
    f.mockRestore();
  });
});

describe("Products tab: server-side sort", () => {
  it("sends sort / dir / launched_within, changes the query key, and goes back to page 1", async () => {
    products = make(250);
    mount();
    await waitFor(() => expect(text()).toContain("1–25 of 250"));
    expect(lastCall()).toEqual({ limit: "25", offset: "0" });

    // page 2, then change the sort: back to offset 0 with the new sort, no fetch of page 2 in the new order
    await click(document.querySelector('[aria-label="Next page"]'));
    await waitFor(() => expect(lastCall()).toEqual({ limit: "25", offset: "25" }));
    getProducts.mockClear();
    await select("Sort by", "growth");
    await waitFor(() => expect(lastCall()).toEqual({ limit: "25", offset: "0", sort: "growth", dir: "desc" }));
    expect(getProducts.mock.calls.every(c => c[0]?.offset === "0")).toBe(true);
    await waitFor(() => expect(text()).toContain("1–25 of 250"));

    await click(document.querySelector('[aria-label="Sorted high to low"]'));
    await waitFor(() => expect(lastCall()).toEqual({ limit: "25", offset: "0", sort: "growth", dir: "asc" }));

    await click(document.querySelector('[aria-label="Next page"]'));
    await waitFor(() => expect(lastCall()).toMatchObject({ offset: "25" }));
    await select("Launched", "30d");
    await waitFor(() => expect(lastCall()).toEqual(
      { limit: "25", offset: "0", sort: "growth", dir: "asc", launched_within: "30" }));

    const keys = listKeys().map(k => JSON.stringify(k.slice(4)));
    expect(keys).toContain(JSON.stringify(["virality_score", "desc", null, 1]));
    expect(keys).toContain(JSON.stringify(["growth", "desc", null, 1]));
    expect(keys).toContain(JSON.stringify(["growth", "asc", 30, 1]));
  });

  it("clicking the Revenue header sorts on the server; price/units are no longer client sorts", async () => {
    products = make(60);
    mount();
    await waitFor(() => expect(allByText("Revenue 1d").length).toBeGreaterThan(0));
    await click(allByText("Revenue 1d").map(e => e.closest("th")).find(Boolean));
    await waitFor(() => expect(lastCall()).toEqual({ limit: "25", offset: "0", sort: "gmv_7d", dir: "desc" }));
    // rows stay in server order (the mock ignores sort, like an old API): no client re-sort
    const names = Array.from(document.querySelectorAll("tbody tr")).map(r => r.textContent ?? "");
    expect(names[0]).toContain("Test product 0");
    expect(names[1]).toContain("Test product 1");
    expect(text()).toContain("1–25 of 60");
  });

  it("Free: sends growth / launched sorts, never a revenue sort, and keeps the server's rows", async () => {
    Object.assign(planState, { plan: "free", isFree: true, isPaid: false });
    respPlan = "free";
    products = make(30);
    mount();
    await waitFor(() => expect(allByText("Test product 9").length).toBeGreaterThan(0));
    const opts = Array.from(document.querySelectorAll('select[aria-label="Sort by"] option')).map(o => o.getAttribute("value"));
    expect(opts).toEqual(["virality", "growth", "launched"]);
    expect(document.querySelectorAll("thead th.cursor-pointer").length).toBe(1);   // only Score
    await select("Launched", "7d");
    await waitFor(() => expect(lastCall()).toEqual({ limit: "25", offset: "0", launched_within: "7" }));
    // the old client filter dropped rows without a recent launch_date; now the server decides
    await waitFor(() => expect(allByText("Test product 1").length).toBeGreaterThan(0));
    await select("Sort by", "launched");
    await waitFor(() => expect(lastCall()).toEqual(
      { limit: "25", offset: "0", sort: "launch_date", dir: "desc", launched_within: "7" }));
    expect(getProducts.mock.calls.some(c => c[0]?.sort === "gmv_7d")).toBe(false);
  });
});
