/* Products page after the split: creators tab locks, daily quota, unlock return and supplier polling via React Query. */
import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { render, cleanup, buttonsNamed, waitFor } from "./miniRender";

const product = { id: "p1", product_name: "Lamp", category: "Home", tiktok_price: 20, gmv_7d: 1000, units_sold_7d: 50, virality_score: 80, trend_phase: "rising" };
const calls = vi.hoisted(() => ({ access: 0, job: 0 }));
const state = vi.hoisted(() => ({ creators: null as any, suppliers: null as any }));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/usePlan", () => ({ usePlan: () => ({ plan: "pro", isFree: false, isPaid: true, isLoading: false, label: "Pro" }) }));
const getProducts = vi.fn(async () => ({ plan: "pro", products: [product], total_available: 1 }));
vi.mock("@/lib/api", async (orig) => {
  const real: any = await orig();
  return { ...real, api: {
    getProducts: () => getProducts(),
    getCredits: async () => ({ credits: { credits_total: 50, credits_remaining: 49 } }),
    getShops: async () => ({ shops: [] }),
    getCreators: async () => { if (state.creators instanceof Error) throw state.creators; return state.creators; },
    getProductAccess: async () => { calls.access += 1; return { creators: calls.access >= 2 }; },
    getSuppliers: async () => state.suppliers,
    getSourcingJob: async () => { calls.job += 1; return calls.job >= 2 ? { status: "done", suppliers: [{ supplier_name: "Acme Co", unit_cost_min: 4 }] } : { status: "running" }; },
    getProductCreators: async () => ({ exact: [], similar: [], summary: {} }),
  } };
});

import Products from "@/pages/Products";
import { ApiError } from "@/lib/api";

const mount = (url = "/products") => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[url]}><Products /></MemoryRouter></QueryClientProvider>);
const text = () => document.body.textContent ?? "";
const click = (el: Element | undefined) => act(() => { (el as HTMLElement).click(); });
const tab = (name: string) => Array.from(document.querySelectorAll("button")).find(b => b.textContent?.startsWith(name));

afterEach(() => { cleanup(); getProducts.mockClear(); calls.access = 0; calls.job = 0; });

describe("Creators tab", () => {
  it("renders fully locked rows (no handle) without inventing one", async () => {
    state.creators = { plan: "free", creators: [
      { locked: true, handle: "ja***e", followers: 12000, has_email: true, email_masked: "j***@gmail.com" },
      { locked: true, handle: null, followers: null, has_email: false },
    ] };
    mount();
    await click(tab("Creators"));
    await waitFor(() => expect(text()).toContain("@ja***e"));
    expect(text()).toContain("j***@gmail.com");
    expect(text()).toContain("Locked");
  });

  it("shows the daily-limit message from a 429", async () => {
    state.creators = new ApiError("You've reached today's limit of 200 creator lookups. It resets tomorrow.", { status: 429, kind: "rate_limit", code: "daily_limit" });
    mount();
    await click(tab("Creators"));
    await waitFor(() => expect(text()).toContain("You've reached today's limit of 200 creator lookups"));
  });
});

describe("unlock return", () => {
  it("re-reads access with refetchInterval until the webhook landed, then refreshes the list", async () => {
    mount("/products?unlock=success&product=p1");
    await waitFor(() => expect(calls.access).toBe(1));
    const before = getProducts.mock.calls.length;
    await waitFor(() => expect(calls.access).toBe(2), 5000);
    await waitFor(() => expect(getProducts.mock.calls.length).toBeGreaterThan(before));
  }, 10_000);
});

describe("supplier drawer", () => {
  it("shows suppliers for a direct answer", async () => {
    state.suppliers = { success: true, suppliers: [{ supplier_name: "Direct Ltd", unit_cost_min: 5 }] };
    mount();
    await waitFor(() => expect(buttonsNamed("Suppliers").length).toBeGreaterThan(0));
    await click(buttonsNamed("Suppliers")[0]);
    await click(buttonsNamed("Alibaba")[0]);
    await waitFor(() => expect(text()).toContain("Direct Ltd"));
    expect(text()).toContain("49 of 50 credits");
  });

  it("polls a queued job with refetchInterval until it is done", async () => {
    state.suppliers = { status: "queued", job_id: 7 };
    mount();
    await waitFor(() => expect(buttonsNamed("Suppliers").length).toBeGreaterThan(0));
    await click(buttonsNamed("Suppliers")[0]);
    await click(buttonsNamed("AliExpress")[0]);
    await waitFor(() => expect(text()).toContain("Looking up suppliers"));
    await waitFor(() => expect(text()).toContain("Acme Co"), 6000);
    expect(calls.job).toBe(2);
  }, 10_000);
});
