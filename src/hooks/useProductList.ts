import { useEffect, useMemo, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { api, isApiError } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { usePlan } from "@/hooks/usePlan";
import { useServerConfig } from "@/hooks/useServerConfig";
import {
  productPageParams, readProductPage, catalogueTotal, sortParams, PAGE_SIZE, SORT_PARAM, type SortDir,
} from "@/lib/productPaging";
import { normalizeStage, stagesPresent, STAGE_ORDER } from "@/lib/productFormat";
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
 * Search, stage, sort and "Launched" go to the server (q / trend_phase / sort+dir / launched_within), so they
 * apply to the whole catalogue, not just the rows on screen. Free: the server sorts and filters inside its
 * fixed top N and ignores a revenue sort, so Free never asks for one. An older API ignores sort / dir /
 * launched_within and returns its default order.
 */
export function useProductList() {
  const { user, loading: authLoading } = useAuth();
  const { plan: mePlan, isLoading: planLoading } = usePlan();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [added, setAddedState] = useState<string>("all");
  const [stage, setStage] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("virality");
  const [dir, setDir] = useState<SortDir>("desc");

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

  // Free search and stage are ignored by the server (it returns the same top N), so Free sends neither and
  // the stage is applied to those rows on the client. Sort and "Launched" are applied by the server for
  // every plan (Free: inside its top N), except a revenue sort, which Free never sends.
  const activeSearch = isFree ? "" : debouncedSearch.trim().length >= 2 ? debouncedSearch.trim() : "";
  const serverStage = isFree ? "all" : stage;
  const serverSort = isFree && sort === "gmv" ? null : SORT_PARAM[sort];
  const launchedWithin = ADDED.find(f => f.id === added)?.days ?? null;

  // Search and stage change the server's list: back to page 1.
  useEffect(() => { setPage(1); }, [debouncedSearch, stage]);
  // Sort and "Launched" reset the page in the same update, so the old page number is never fetched
  // with the new order.
  const setAdded = (id: string) => { setAddedState(id); setPage(1); };
  const onSort = (k: SortKey) => {
    if (k === sort) setDir(d => (d === "desc" ? "asc" : "desc"));
    else { setSort(k); setDir("desc"); }
    setPage(1);
  };
  const toggleDir = () => { setDir(d => (d === "desc" ? "asc" : "desc")); setPage(1); };

  // Fires as soon as the session is known (signed out: anon), without waiting for /me.
  const query = useQuery({
    queryKey: ["products-list", user?.id ?? "anon", activeSearch, serverStage, serverSort, dir, launchedWithin, page],
    enabled: !authLoading,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: (count, err) => count < 1 && !(isApiError(err) && ["auth", "upgrade", "forbidden", "rate_limit"].includes(err.kind)),
    queryFn: async () => {
      const sorting = { sort: serverSort, dir, launchedWithin };
      const params = productPageParams({ page, stage: serverStage, search: activeSearch, ...sorting });
      const offset = Number(params.offset);
      const res = activeSearch
        ? await api.searchProducts(activeSearch, PAGE_SIZE, offset, sortParams(sorting))
        : await api.getProducts(params);
      return readProductPage(res, offset);
    },
  });
  const data = query.data;
  useEffect(() => { if (data?.plan) setListPlan(data.plan); }, [data?.plan]);
  const config = useServerConfig(data?.raw);

  const items: any[] = useMemo(() => data?.rows ?? [], [data]);

  // Rows in server order. Paid pages are already stage-filtered by the server (which also splits v1
  // "watch" rows); Free gets its whole top N, so its stage chip filters here.
  const rows = useMemo(
    () => (isFree && stage !== "all" ? items.filter(p => normalizeStage(p.trend_phase) === stage) : items),
    [items, stage, isFree]);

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
    search, setSearch, added, setAdded, stage, setStage, sort, dir, onSort, toggleDir, stageOptions,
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
