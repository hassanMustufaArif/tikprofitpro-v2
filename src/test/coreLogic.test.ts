import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  shopFootprint, productPageParams, readProductPage, pageWindow, catalogueTotal, PAGE_SIZE,
} from "@/lib/productPaging";

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));

describe("server pagination", () => {
  it("asks for one 25-row page with the stage filter (search goes to q)", () => {
    expect(PAGE_SIZE).toBe(25);
    expect(productPageParams({ page: 3, stage: "rising" })).toEqual({ limit: "25", offset: "50", trend_phase: "rising" });
    expect(productPageParams({ page: 1, stage: "all" })).toEqual({ limit: "25", offset: "0" });
    expect(productPageParams({ page: 2, stage: "rising", search: "lamp" })).toEqual({ limit: "25", offset: "25", q: "lamp" });
    expect(productPageParams({ page: 0 })).toEqual({ limit: "25", offset: "0" });
  });

  it("reads the total from total_available", () => {
    const p = readProductPage({ plan: "pro", products: rows(25), total_available: 240 }, 50);
    expect(p.total).toBe(240);
    expect(p.hasMore).toBe(true);
    expect(readProductPage({ plan: "pro", products: rows(15), total_available: 240 }, 225).hasMore).toBe(false);
  });

  it("falls back to the rows on hand when an older API sends no total_available", () => {
    const full = readProductPage({ plan: "pro", products: rows(25) }, 0);
    expect(full.total).toBeNull();
    expect(full.hasMore).toBe(true);
    const short = readProductPage({ plan: "pro", products: rows(7) }, 50);
    expect(short.total).toBe(57);
    expect(short.hasMore).toBe(false);
    expect(readProductPage(undefined, 0).rows).toEqual([]);
  });

  it("treats the Free list as one page; total_available is the catalogue behind the cap", () => {
    const res = { plan: "free", products: rows(10), total_available: 200 };
    const p = readProductPage(res, 0);
    expect(p.total).toBe(10);
    expect(p.hasMore).toBe(false);
    expect(catalogueTotal(res, 10)).toBe(200);
    expect(catalogueTotal({ total_available: 10 }, 10)).toBeNull();
    expect(catalogueTotal({}, 10)).toBeNull();
    // current API: total_available capped at the Free limit, catalogue size in catalogue_total
    expect(catalogueTotal({ total_available: 10, catalogue_total: 200 }, 10)).toBe(200);
  });

  it("windows the page buttons", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(1, 200)).toEqual([1, 2, "…", 200]);
    expect(pageWindow(50, 200)).toEqual([1, "…", 49, 50, 51, "…", 200]);
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(4, null, true)).toEqual([1, 2, 3, 4, 5]);   // unknown total: one page ahead
    expect(pageWindow(9, null, true)).toEqual([1, "…", 8, 9, 10]);
  });
});

describe("shopFootprint", () => {
  const items = [
    { shop_name: "Medicube  US Store", revenue_window: 300 },
    { shop_name: "medicube us store", revenue_window: 100 },
    { shop_name: "Other", revenue_window: 600 },
    { shop_name: null, revenue_window: 1000 },
  ];
  const rev = (p: any) => Number(p.revenue_window) || null;
  it("counts a shop's products and revenue share, name-insensitive", () => {
    expect(shopFootprint(items, "MEDICUBE US STORE", rev)).toEqual({ count: 2, revenue: 400, sharePct: 20 });
    expect(shopFootprint(items, "Nobody", rev)).toBeNull();
    expect(shopFootprint(items, "", rev)).toBeNull();
  });
});

// usePlan's loader: /me first (admins = ultimate), Supabase users.plan as the fallback.
const getMe = vi.fn();
const maybeSingle = vi.fn();
vi.mock("@/lib/api", () => ({ api: { getMe: () => getMe() } }));
vi.mock("@/lib/supabase", () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => maybeSingle() }) }) }) },
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null, loading: false }) }));

describe("loadPlan", () => {
  beforeEach(() => { getMe.mockReset(); maybeSingle.mockReset(); });

  it("uses the API's effective plan: admin with a free billing plan is ultimate", async () => {
    const { loadPlan } = await import("@/hooks/usePlan");
    getMe.mockResolvedValue({ plan: "ultimate", billing_plan: "free", admin: true });
    expect(await loadPlan("boss@x.com")).toMatchObject({ plan: "ultimate", billingPlan: "free", admin: true });
    expect(maybeSingle).not.toHaveBeenCalled();
  });

  it("falls back to users.plan when /me is missing (old API)", async () => {
    const { loadPlan } = await import("@/hooks/usePlan");
    getMe.mockRejectedValue(new Error("404"));
    maybeSingle.mockResolvedValue({ data: { plan: " Pro " } });
    expect(await loadPlan("a@b.c")).toMatchObject({ plan: "pro", billingPlan: "pro", admin: false });
  });
});
