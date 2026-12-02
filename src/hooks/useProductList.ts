import { useEffect, useMemo, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { api, isApiError } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { usePlan } from "@/hooks/usePlan";
import { useServerConfig } from "@/hooks/useServerConfig";
import {
  productPageParams, readProductPage, catalogueTotal, PAGE_SIZE,
} from "@/lib/productPaging";
import { displayPrice, normalizeStage, stagesPresent, STAGE_ORDER } from "@/lib/productFormat";
import { isNewProduct, scoreSortValue } from "@/lib/productRow";
import type { SortKey } from "@/components/products/ui";

/* eslint-disable @typescript-eslint/no-explicit-any -- product rows are untyped across the app */

export const ADDED = [
  { id: "all", label: "Any time", days: null },
  { id: "7d",  label: "Last 7 days", days: 7 },
  { id: "30d", label: "Last 30 days", days: 30 },
  { id: "90d", label: "Last 90 days", days: 90 },
  { id: "6m",  label: "Last 6 months", days: 180 },
  { id: "12m", label: "Last 12 months", days: 365 },
] as const;

/**
 * The product list: one server page per request, plus the plan, features and limits the server applied.
 * Search and stage go to the server (q / trend_phase). "Launched" and column sorting have no server
 * parameter yet, so they apply to the rows on screen (the whole list for Free, the current page for paid).
 */
export function useProductList() {
  const { user, loading: authLoading } = useAuth();
  const { plan: mePlan, isLoading: planLoading } = usePlan();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [added, setAdded] = useState<string>("all");
  const [stage, setStage] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("virality");
  const [dir, setDir] = useState<"desc" | "asc">("desc");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  // The plan the server applied to the last list response wins; /me is only the first guess.
  const [listPlan, setListPlan] = useState<string | null>(null);
  useEffect(() => { setListPlan(null); }, [user?.id]);
  const plan = listPlan ?? mePlan;
  const isFree = plan === "free";
  const planKnown = listPlan !== null || !planLoading;

  // Free search and filters are ignored by the server (it returns the same top N), so Free sends neither;
  // stage / launched / sort are applied to those rows on the client instead.
  const activeSearch = isFree ? "" : debouncedSearch.trim().length >= 2 ? debouncedSearch.trim() : "";
  const serverStage = isFree ? "all" : stage;

  // Search and stage change the server's list: back to page 1.
  useEffect(() => { setPage(1); }, [debouncedSearch, stage]);

  // Fires as soon as the session is known (signed out: anon), without waiting for /me.
  const query = useQuery({
    queryKey: ["products-list", user?.id ?? "anon", activeSearch, serverStage, page],
    enabled: !authLoading,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: (count, err) => count < 1 && !(isApiError(err) && ["auth", "upgrade", "forbidden", "rate_limit"].includes(err.kind)),
    queryFn: async () => {
      const params = productPageParams({ page, stage: serverStage, search: activeSearch });
      const offset = Number(params.offset);
      const res = activeSearch
        ? await api.searchProducts(activeSearch, PAGE_SIZE, offset)
        : await api.getProducts(params);
      return readProductPage(res, offset);
    },
  });
  const data = query.data;
  useEffect(() => { if (data?.plan) setListPlan(data.plan); }, [data?.plan]);
  const config = useServerConfig(data?.raw);

  const items: any[] = useMemo(() => data?.rows ?? [], [data]);

  const onSort = (k: SortKey) => {
    if (k === sort) setDir(d => (d === "desc" ? "asc" : "desc"));
    else { setSort(k); setDir(k === "price" ? "asc" : "desc"); }
  };

  const rows = useMemo(() => {
    const days = ADDED.find(f => f.id === added)?.days ?? null;
    let r = days !== null ? items.filter(p => isNewProduct(p, days)) : items;
    // Paid pages are already stage-filtered by the server (which also splits v1 "watch" rows).
    if (isFree && stage !== "all") r = r.filter(p => normalizeStage(p.trend_phase) === stage);
    const val = (p: any): number => {
      switch (sort) {
        case "gmv": return Number(p.gmv_7d) || 0;
        case "units": return Number(p.units_sold_7d) || 0;
        case "views": return Number(p.video_views) || 0;
        case "creators": return Number(p.creator_count) || 0;
        case "price": return displayPrice(p) ?? 0;
        case "newest": return new Date(p.created_at || p.first_seen_at || 0).getTime();
        default: return scoreSortValue(p);
      }
    };
    return [...r].sort((a, b) => (dir === "desc" ? val(b) - val(a) : val(a) - val(b)));
  }, [items, added, stage, sort, dir, isFree]);

  // Stage chips: every stage seen so far (a server-filtered page only holds one stage).
  const [seenStages, setSeenStages] = useState<string[]>([]);
  useEffect(() => {
    const present = stagesPresent(items);
    setSeenStages(prev => (present.every(s => prev.includes(s)) ? prev : [...new Set([...prev, ...present])]));
  }, [items]);
  const stageOptions = ["all", ...STAGE_ORDER.filter(s => seenStages.includes(s) || s === stage)];

  const total: number | null = data?.total ?? null;
  return {
    // filters
    search, setSearch, added, setAdded, stage, setStage, sort, dir, onSort, stageOptions,
    // paging
    page, setPage, total, hasMore: !!data?.hasMore, firstRow: data?.offset ?? 0,
    totalPages: total != null ? Math.max(1, Math.ceil(total / PAGE_SIZE)) : null,
    // data
    items, rows, raw: data?.raw, isLoading: authLoading || query.isLoading, isPlaceholderData: query.isPlaceholderData, error: query.error,
    // plan & server config
    plan, isFree, planKnown, config,
    catalogueSize: isFree ? catalogueTotal(data?.raw, items.length) : null,
  };
}

export type ProductList = ReturnType<typeof useProductList>;
