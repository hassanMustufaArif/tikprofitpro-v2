import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import {
  Search, Loader2, X, Lock, ChevronLeft, ChevronRight, ChevronDown, ArrowUpRight,
  ArrowDown, ArrowUp, Package, ShoppingBag, Factory, ExternalLink,
} from "lucide-react";
import ListProductModal from "@/components/ListProductModal";
import { track } from "@/lib/track";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, isApiError, API_MESSAGES } from "@/lib/api";
import { usePlan } from "@/hooks/usePlan";
import { calcProfit, DEFAULT_CREATOR_PCT, DEFAULT_REFERRAL_PCT } from "@/lib/fees";
import { safeUrl, safeImageSrc } from "@/lib/safeUrl";
import {
  displayPrice, isEstimated7d, latestDataDate, rankSuppliers, normalizeStage, stagesPresent, STAGE_ORDER,
  commonWindowDays, windowText, revenueFor, unitsFor,
} from "@/lib/productFormat";
import { useAuth } from "@/contexts/AuthContext";
import {
  shopFootprint, productPageParams, readProductPage, catalogueTotal, pageWindow, PAGE_SIZE,
} from "@/lib/productPaging";
import { useServerConfig } from "@/hooks/useServerConfig";
import { BlurredValue, CreatorsSection, SuppliersTeaser } from "@/components/ProductUnlock";

/* ─────────────────────────── formatting ─────────────────────────── */

const fmtNum = (n: any) => {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return "—";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return Math.round(v).toLocaleString();
};

const fmtUsd = (n: any) => {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return "—";
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
};

const fmtPct = (n: any) => {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return null;
  return `${v > 0 ? "+" : ""}${v >= 100 || v <= -100 ? Math.round(v) : v.toFixed(1)}%`;
};

const leafCategory = (c?: string) => (c ?? "").split(">").map(s => s.trim()).filter(Boolean).pop() ?? "";

const isNewProduct = (product: any, days: number | null) => {
  if (!days) return false;
  // launch_date = when the product went on sale on TikTok Shop. created_at is only when it
  // entered our DB, which is the same moment for every product in a fresh import.
  const raw = product.launch_date || product.first_seen_at || product.created_at || product.date_added;
  if (!raw || typeof raw !== "string") return false;
  const createdAt = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T00:00:00Z`)
    : new Date(raw.includes("T") ? raw : raw.replace(" ", "T") + "Z");
  const t = createdAt.getTime();
  return Number.isFinite(t) && (Date.now() - t) / 86_400_000 <= days;
};

// Data-quality guards: hide values that are clearly ingestion errors instead of showing them as facts.
const adSpendValue = (p: any): number | null => {
  const v = Number(p?.ad_spend);
  if (!Number.isFinite(v) || v <= 0) return null;
  if (Number(p?.video_views) > 0 && v === Number(p.video_views)) return null; // known ingestion bug
  return v;
};

// Price: a cents-looking value is read as dollars when the sales data agrees; anything else shows "—".
const Price = ({ p }: { p: any }) => {
  const v = displayPrice(p);
  return v == null
    ? <span className="text-muted-foreground" title="Price not available for this product">—</span>
    : <>${v.toFixed(2)}</>;
};

// Marks 7-day figures that were extrapolated from a shorter window (FastMoss exports are 1 day).
const Est = ({ p }: { p: any }) =>
  isEstimated7d(p) ? <span className="ml-1 text-[10px] font-normal text-muted-foreground" title="Estimated: scaled up from a shorter sales window">est.</span> : null;

/* ─────────────────────────── small pieces ─────────────────────────── */

// Stages written by import_kalodata.py v2 (from real week-over-week history).
// hot/watch/stable are kept so rows from the old importer still render.
const STAGE: Record<string, { label: string; text: string; bg: string; dot: string }> = {
  emerging:  { label: "Emerging",  text: "#6941C6", bg: "#F4F3FF", dot: "#7A5AF8" },
  rising:    { label: "Rising",    text: "#067647", bg: "#ECFDF3", dot: "#12B76A" },
  peaking:   { label: "Peaking",   text: "#B54708", bg: "#FFFAEB", dot: "#F79009" },
  saturated: { label: "Saturated", text: "#B42318", bg: "#FEF3F2", dot: "#F04438" },
  unknown:   { label: "New data",  text: "#475467", bg: "#F2F4F7", dot: "#98A2B3" },
  hot:       { label: "Hot",       text: "#B42318", bg: "#FEF3F2", dot: "#F04438" },
  watch:     { label: "Watch",     text: "#B54708", bg: "#FFFAEB", dot: "#F79009" },
  stable:    { label: "Stable",    text: "#475467", bg: "#F2F4F7", dot: "#98A2B3" },
};

const StagePill = ({ phase }: { phase?: string }) => {
  // DB values are v1 names (hot/rising/watch/pass); normalizeStage maps them to these keys.
  const s = STAGE[normalizeStage(phase)] ?? STAGE.unknown;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap" style={{ color: s.text, background: s.bg }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.dot }} />
      {s.label}
    </span>
  );
};

const Score = ({ v }: { v: any }) => {
  const n = Math.max(0, Math.min(100, Number(v) || 0));
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-1 w-10 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full bg-foreground/70" style={{ width: `${n}%` }} />
      </div>
      <span className="w-6 text-right tabular-nums">{n}</span>
    </div>
  );
};

const Delta = ({ v }: { v: any }) => {
  const t = fmtPct(v);
  if (!t) return null;
  return <div className={`text-[11px] tabular-nums ${Number(v) > 0 ? "app-up" : "app-down"}`}>{t}</div>;
};

const Thumb = ({ src: rawSrc, alt, size = 40 }: { src?: string; alt: string; size?: number }) => {
  const [broken, setBroken] = useState(false);
  const src = safeImageSrc(rawSrc);
  return src && !broken ? (
    <img src={src} alt={alt} onError={() => setBroken(true)} loading="lazy"
      className="rounded-md object-cover shrink-0 border border-border bg-muted" style={{ width: size, height: size }} />
  ) : (
    <div className="rounded-md shrink-0 border border-border bg-muted flex items-center justify-center text-muted-foreground" style={{ width: size, height: size }}>
      <Package className="h-4 w-4" strokeWidth={1.5} />
    </div>
  );
};

type SortKey = "virality" | "gmv" | "units" | "views" | "creators" | "price" | "newest";

const SortTh = ({ k, label, sort, dir, onSort, className = "" }: {
  k: SortKey; label: string; sort: SortKey; dir: "desc" | "asc"; onSort: (k: SortKey) => void; className?: string;
}) => (
  <th className={`app-th app-num cursor-pointer hover:text-foreground ${sort === k ? "text-foreground" : ""} ${className}`} onClick={() => onSort(k)}>
    <span className="inline-flex items-center gap-1">
      {label}
      {sort === k && (dir === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
    </span>
  </th>
);

const Drawer = ({ onClose, children, width = 560 }: { onClose: () => void; children: React.ReactNode; width?: number }) => createPortal(
  <div className="fixed inset-0 z-50 flex justify-end bg-black/20" onClick={onClose}>
    <div className="h-full w-full bg-card border-l border-border overflow-y-auto shadow-[0_0_0_1px_rgba(0,0,0,0.02),-12px_0_32px_-12px_rgba(0,0,0,0.12)] animate-in slide-in-from-right duration-200"
      style={{ maxWidth: width }} onClick={e => e.stopPropagation()}>
      {children}
    </div>
  </div>,
  document.body
);

const DrawerHeader = ({ title, sub, onClose, left }: { title: React.ReactNode; sub?: React.ReactNode; onClose: () => void; left?: React.ReactNode }) => (
  <div className="sticky top-0 z-10 bg-card border-b border-border px-5 py-4 flex items-start gap-3">
    {left}
    <div className="min-w-0 flex-1">
      <h2 className="text-[15px] font-semibold leading-snug text-foreground line-clamp-2">{title}</h2>
      {sub && <div className="mt-1 text-[12px] text-muted-foreground">{sub}</div>}
    </div>
    <button onClick={onClose} aria-label="Close" className="h-8 w-8 -mr-1 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
      <X className="h-4 w-4" />
    </button>
  </div>
);

const Stat = ({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) => (
  <div className="px-4 py-3">
    <div className="text-[12px] text-muted-foreground">{label}</div>
    <div className="mt-0.5 text-[18px] font-semibold tabular-nums text-foreground">{value}</div>
    {sub}
  </div>
);

const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="py-14 text-center text-[13px] text-muted-foreground">{children}</div>
);

const UpgradeRow = ({ text, cta }: { text: string; cta?: string }) => (
  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-border bg-muted/40 px-4 py-3">
    <div className="flex items-center gap-2 text-[13px] text-foreground">
      <Lock className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} /> {text}
    </div>
    <Link to="/pricing" onClick={() => track("upgrade_click", { from: "products_row" })} className="app-btn">{cta ?? "Upgrade to Pro · $39/mo"}</Link>
  </div>
);

// Free blur: the API sent no revenue for this row (gmv_locked). The server decides; no client flag.
const gmvLocked = (p: any) => p?.gmv_locked === true;
const fakeUnits = (seed: any) => ["1.4K", "820", "3.1K", "560", "2.2K"][String(seed ?? "").length % 5];

/* ─────────────────────────── config ─────────────────────────── */

const ADDED = [
  { id: "all", label: "Any time", days: null },
  { id: "7d",  label: "Last 7 days", days: 7 },
  { id: "30d", label: "Last 30 days", days: 30 },
  { id: "90d", label: "Last 90 days", days: 90 },
  { id: "6m",  label: "Last 6 months", days: 180 },
  { id: "12m", label: "Last 12 months", days: 365 },
];


const PLATFORMS = [
  { id: "alibaba",    label: "Alibaba",    note: "Factories, bulk" },
  { id: "aliexpress", label: "AliExpress", note: "Small orders" },
  { id: "amazon",     label: "Amazon (beta)", note: "US retail" },
];

const ITEMS_PER_PAGE = PAGE_SIZE;

/* ─────────────────────────── page ─────────────────────────── */

const Products = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [added, setAdded] = useState("all");
  const [stage, setStage] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("virality");
  const [dir, setDir] = useState<"desc" | "asc">("desc");
  const [activeTab, setActiveTab] = useState<"products" | "shops" | "creators">("products");
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [supplierProduct, setSupplierProduct] = useState<any>(null);
  const [supplierPlatform, setSupplierPlatform] = useState<string | null>(null);
  const [supplierResults, setSupplierResults] = useState<any[] | null>(null);
  const [supplierLoading, setSupplierLoading] = useState(false);
  const [supplierError, setSupplierError] = useState<string | null>(null);
  // Optional server message shown with the "upgrade" / "confirm_email" prompts.
  const [supplierErrorText, setSupplierErrorText] = useState<string | null>(null);
  const [selectedShop, setSelectedShop] = useState<any>(null);
  const [listProductItem, setListProductItem] = useState<any>(null);
  const [shopSearch, setShopSearch] = useState("");
  const [creatorSearch, setCreatorSearch] = useState("");
  const [creatorType, setCreatorType] = useState("all");

  // Journey tracking: one product_view per opened product, whichever row or button opened it.
  useEffect(() => {
    if (selectedProduct?.id) track("product_view", { id: selectedProduct.id });
  }, [selectedProduct?.id]);

  const { user, loading: authLoading } = useAuth();
  const { plan: mePlan, isLoading: planLoading } = usePlan();
  const { data: creditsData } = useQuery({ queryKey: ["credits"], queryFn: () => api.getCredits(), retry: false, enabled: !!user });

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

  // Free search and filters are ignored by the server (it returns the same top 10), so Free sends neither;
  // stage / launched / sort are applied to those 10 rows on the client instead.
  const activeSearch = isFree ? "" : debouncedSearch.trim().length >= 2 ? debouncedSearch.trim() : "";
  const serverStage = isFree ? "all" : stage;

  // One page per request (server-side paging). Fires as soon as the session is known (signed out: anon),
  // without waiting for /me: the response says which plan the server applied.
  const { data: page, isLoading: productsLoading, isPlaceholderData, error } = useQuery({
    queryKey: ["products-list", user?.id ?? "anon", activeSearch, serverStage, currentPage],
    enabled: !authLoading,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: (count, err) => count < 1 && !(isApiError(err) && ["auth", "upgrade", "forbidden", "rate_limit"].includes(err.kind)),
    queryFn: async () => {
      const params = productPageParams({ page: currentPage, stage: serverStage, search: activeSearch });
      const offset = Number(params.offset);
      const res = activeSearch
        ? await api.searchProducts(activeSearch, PAGE_SIZE, offset)
        : await api.getProducts(params);
      return readProductPage(res, offset);
    },
  });
  useEffect(() => { if (page?.plan) setListPlan(page.plan); }, [page?.plan]);
  const config = useServerConfig(page?.raw);
  const FREE_BLUR = config.features.free_blur;
  const CREATORS_V2 = config.features.creators_v2;
  const isLoading = authLoading || productsLoading;

  // Back from the unlock checkout (/products?unlock=success&product=<id>): re-read until the webhook landed.
  const location = useLocation();
  const navigate = useNavigate();
  const [unlockWatch, setUnlockWatch] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("unlock") !== "success") return;
    setUnlockWatch(q.get("product") || "");
    navigate(location.pathname, { replace: true });
  }, [location.search, location.pathname, navigate]);
  useEffect(() => {
    if (unlockWatch === null) return;
    let stop = false;
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ["products-list"] });
      if (unlockWatch) {
        queryClient.invalidateQueries({ queryKey: ["product-creators", unlockWatch] });
        queryClient.invalidateQueries({ queryKey: ["suppliers-teaser", unlockWatch] });
      }
    };
    (async () => {
      for (let i = 0; i < 40 && !stop; i++) {
        try {
          const a = unlockWatch ? await api.getProductAccess(unlockWatch) : null;
          if (!unlockWatch || a?.creators || a?.suppliers || (a?.spare_unlocks ?? 0) > 0) { refresh(); break; }
        } catch { /* keep trying */ }
        await new Promise(r => setTimeout(r, 3000));
      }
      if (!stop) setUnlockWatch(null);
    })();
    return () => { stop = true; };
  }, [unlockWatch, queryClient]);

  // Search and stage change the server's list; launched / sort only reorder or narrow the page on screen.
  useEffect(() => { setCurrentPage(1); }, [debouncedSearch, stage]);

  const creditInfo = creditsData?.credits ?? creditsData ?? {};
  const items: any[] = useMemo(() => page?.rows ?? [], [page]);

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
        default: return Number(p.virality_score) || 0;
      }
    };
    return [...r].sort((a, b) => (dir === "desc" ? val(b) - val(a) : val(a) - val(b)));
  }, [items, added, stage, sort, dir, isFree]);

  // The server already capped Free at its limit and returns one page for paid plans.
  const visible = rows;
  const pageRows = rows;
  const listTotal: number | null = page?.total ?? null;
  const totalPages: number | null = listTotal != null ? Math.max(1, Math.ceil(listTotal / ITEMS_PER_PAGE)) : null;
  const hasMore = !!page?.hasMore;
  const catalogueSize = isFree ? catalogueTotal(page?.raw, items.length) : null;
  const firstRow = page?.offset ?? 0;   // the rows on screen (the previous page while the next loads)
  // FastMoss exports are 1-day windows. When every row shares one window, show that window's real
  // revenue/units with an honest label instead of a "7d" figure extrapolated x7.
  const win = commonWindowDays(items);
  const revVal = (p: any): number | null => (win ? revenueFor(p, win) : Number(p.gmv_7d) || null);
  const unitsVal = (p: any): number | null => (win ? unitsFor(p, win) : Number(p.units_sold_7d) || null);
  const winShort = win ? `${win}d` : "7d";
  // Stage chips: every stage seen so far (a server-filtered page only holds one stage).
  const [seenStages, setSeenStages] = useState<string[]>([]);
  useEffect(() => {
    const present = stagesPresent(items);
    setSeenStages(prev => (present.every(s => prev.includes(s)) ? prev : [...new Set([...prev, ...present])]));
  }, [items]);
  const stageOptions = ["all", ...STAGE_ORDER.filter(s => seenStages.includes(s) || s === stage)];
  // A revenue total only means something when the whole list is on screen.
  const wholeList = listTotal != null && listTotal === items.length;
  const totalGmv = wholeList ? visible.reduce((s, p) => s + (revVal(p) || 0), 0) : 0;
  const asOf = latestDataDate(items);
  // How big the selected shop is in the current product list (paid users have the whole list).
  const selectedShopFootprint = selectedShop && !isFree ? shopFootprint(items, selectedShop.shop_name, revVal) : null;

  /* ── supplier lookup (unchanged behaviour) ── */
  const supplierReq = useRef(0);

  const openSupplier = (product: any, e?: React.MouseEvent) => {
    e?.stopPropagation();
    supplierReq.current += 1;
    setSupplierLoading(false);
    setSupplierProduct(product);
    setSupplierPlatform(null);
    setSupplierResults(null);
    setSupplierError(null);
    setSupplierErrorText(null);
  };

  const searchPlatform = async (platform: string) => {
    if (!supplierProduct) return;
    // Journey tracking: the real supplier search starts here, when a marketplace is chosen.
    track("supplier_search", { id: supplierProduct.id, platform });
    const reqId = ++supplierReq.current;
    setSupplierPlatform(platform);
    setSupplierLoading(true);
    setSupplierResults(null);
    setSupplierError(null);
    setSupplierErrorText(null);
    try {
      let data: any = null;
      // A Free user who bought this product's unlock gets its suppliers without credits.
      if (FREE_BLUR && isFree && platform !== "amazon") {
        try {
          const access = await api.getProductAccess(supplierProduct.id);
          if (access?.suppliers) data = await api.getUnlockedSuppliers(supplierProduct.id, platform);
        } catch { data = null; }
        if (reqId !== supplierReq.current) return;
      }
      if (data === null) data = await api.getSuppliers(supplierProduct.id, platform);
      if (reqId !== supplierReq.current) return;
      if (data?.status === "queued" && data?.job_id) {
        for (let i = 0; i < 60; i++) {
          await new Promise(r => setTimeout(r, 3000));
          if (reqId !== supplierReq.current) return;
          const job = await api.getSourcingJob(data.job_id);
          if (job.status === "done") { data = { success: true, suppliers: job.suppliers ?? [] }; break; }
          if (job.status === "no_match" || job.status === "failed") {
            data = { success: false, message: job.status === "no_match"
              ? "No suppliers found for this product yet. Your credit was not used."
              : "The search couldn't finish this time. Your credit was not used." };
            break;
          }
        }
        if (data?.status === "queued") data = { success: false, message: "This is taking longer than usual. Reopen the product in a few minutes; it's free." };
      }
      if (data?.success === false) {
        setSupplierError(data?.message || "No matching suppliers found. Your credit was not used.");
        queryClient.invalidateQueries({ queryKey: ["credits"] });
      } else {
        const results = data?.suppliers ?? data?.results ?? (Array.isArray(data) ? data : []);
        // Server order is the ranking (search relevance); re-sort only when the server sent match scores. Duplicates removed.
        setSupplierResults(rankSuppliers(results).slice(0, 3));
        queryClient.invalidateQueries({ queryKey: ["user-credits-nav"] });
        queryClient.invalidateQueries({ queryKey: ["credits"] });
      }
    } catch (err: any) {
      if (reqId !== supplierReq.current) return;
      if (!isApiError(err)) setSupplierError("Supplier search failed. Your credit was not used.");
      else if (err.code === "no_credits") { track("credits_exhausted"); setSupplierError("no_credits"); }
      else if (err.kind === "auth") setSupplierError("signin");
      else if (err.kind === "confirm_email") { setSupplierError("confirm_email"); setSupplierErrorText(err.message); }
      else if (err.kind === "upgrade") { setSupplierError("upgrade"); setSupplierErrorText(err.message === API_MESSAGES.upgrade ? null : err.message); }
      else if (err.kind === "server") setSupplierError(`${API_MESSAGES.server} Your credit was not used.`);
      else setSupplierError(err.message);
      queryClient.invalidateQueries({ queryKey: ["credits"] });
    } finally {
      if (reqId === supplierReq.current) setSupplierLoading(false);
    }
  };

  const closeSupplier = () => { supplierReq.current += 1; setSupplierLoading(false); setSupplierProduct(null); };

  /* ── shops & creators ── */
  // Only the open tab loads; the plan is in the key so an upgrade never reuses the Free rows.
  const { data: shopsData, error: shopsError, isLoading: shopsLoading } = useQuery({
    queryKey: ["shops", plan], enabled: activeTab === "shops" && planKnown,
    retry: (count, err) => count < 1 && !(isApiError(err) && err.kind === "rate_limit"),
    queryFn: () => api.getShops({ limit: "50", sort_by: "gmv_total" }),
  });
  const { data: creatorsData, error: creatorsError, isLoading: creatorsLoading } = useQuery({
    queryKey: ["creators", plan], enabled: activeTab === "creators" && planKnown,
    retry: (count, err) => count < 1 && !(isApiError(err) && err.kind === "rate_limit"),
    queryFn: () => api.getCreators(),
  });
  const shops: any[] = shopsData?.shops ?? [];
  const creators: any[] = creatorsData?.creators ?? [];

  const shopRows = shops
    .filter(s => !shopSearch || (s.shop_name ?? "").toLowerCase().includes(shopSearch.toLowerCase()))
    .sort((a, b) => (b.gmv_total ?? 0) - (a.gmv_total ?? 0));

  const creatorRows = creators
    .filter(c => (!creatorSearch || (c.username ?? "").toLowerCase().includes(creatorSearch.toLowerCase()))
      && (creatorType === "all" || (c.creator_type ?? "").toLowerCase() === creatorType))
    .sort((a, b) => (b.gmv_total ?? 0) - (a.gmv_total ?? 0));

  const tabs = [
    { id: "products", label: "Products", count: listTotal ?? items.length },
    { id: "shops", label: "New shops", count: shops.length },
    { id: "creators", label: "Creators", count: creators.length },
  ] as const;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 pb-20 md:pb-6">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="app-h1">TikTok Shop research</h1>
        <p className="app-sub">
          US best-sellers, the shops behind them and the creators selling them{asOf ? ` · Sales data to ${asOf}` : ""}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 border-b border-border">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`-mb-px h-10 border-b-2 text-[13px] font-medium transition-colors ${
              activeTab === t.id ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {t.label}
            {t.count > 0 && <span className="ml-1.5 text-[12px] tabular-nums text-muted-foreground">{t.count}</span>}
          </button>
        ))}
      </div>

      {/* ══ PRODUCTS ══ */}
      {activeTab === "products" && (
        <div className="app-panel overflow-hidden">
          {/* Filter bar */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-2 border-b border-border p-3">
            {!planKnown ? (
              <div className="h-8 w-full lg:w-72 rounded-md bg-muted animate-pulse" aria-hidden />
            ) : isFree ? (
              <Link to="/pricing" onClick={() => track("upgrade_click", { from: "products_search" })} className="relative flex h-8 w-full lg:w-72 items-center rounded-md border border-dashed border-border bg-muted/40 pl-8 pr-3 text-[13px] text-muted-foreground hover:text-foreground"
                title="Search is on Pro. The Free plan shows the top 10 products.">
                <Lock className="absolute left-2.5 h-3.5 w-3.5" strokeWidth={1.75} /> Upgrade to search
              </Link>
            ) : (
              <div className="relative w-full lg:w-72">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search product names"
                  className="h-8 w-full rounded-md border border-border bg-card pl-8 pr-3 text-[13px] outline-none placeholder:text-muted-foreground focus:border-foreground/40" />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <label className="app-chip relative pr-7">
                <span className="text-muted-foreground">Launched</span>
                <select value={added} onChange={e => setAdded(e.target.value)} className="appearance-none bg-transparent outline-none cursor-pointer">
                  {ADDED.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-muted-foreground" />
              </label>
              <div className="inline-flex h-8 items-center rounded-md border border-border p-0.5">
                {stageOptions.map(s => (
                  <button key={s} onClick={() => setStage(s)}
                    className={`h-full rounded px-2.5 text-[12px] font-medium transition-colors ${
                      stage === s ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
                    {s === "all" ? "All stages" : (STAGE[s] ?? STAGE.unknown).label}
                  </button>
                ))}
              </div>
            </div>
            <div className="lg:ml-auto text-[12px] text-muted-foreground tabular-nums whitespace-nowrap">
              <span className="text-foreground font-medium">{(listTotal ?? items.length).toLocaleString()}{listTotal == null && hasMore ? "+" : ""}</span> products
              {FREE_BLUR && isFree && catalogueSize ? <> of {catalogueSize.toLocaleString()}</> : null}
              {totalGmv > 0 && !(FREE_BLUR && visible.some(gmvLocked)) && <> · <span className="text-foreground font-medium">{fmtUsd(totalGmv)}</span> revenue, {win ? windowText(win) : `7 days${visible.some(isEstimated7d) ? " (est.)" : ""}`}</>}
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : error ? (
            isApiError(error) && error.kind === "upgrade" ? (
              <UpgradeRow text={error.message} />
            ) : isApiError(error) && ["rate_limit", "auth", "forbidden"].includes(error.kind) ? (
              <Empty>{error.message}</Empty>
            ) : (
              <Empty>Products didn't load. Refresh the page to try again.</Empty>
            )
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-border bg-muted/40">
                    <tr>
                      <th className="app-th w-10 text-center">#</th>
                      <th className="app-th">Product</th>
                      <SortTh k="price" label="Price" sort={sort} dir={dir} onSort={onSort} />
                      <SortTh k="gmv" label={`Revenue ${winShort}`} sort={sort} dir={dir} onSort={onSort} />
                      <SortTh k="units" label={`Units ${winShort}`} sort={sort} dir={dir} onSort={onSort} />
                      <SortTh k="views" label="Video views" sort={sort} dir={dir} onSort={onSort} className="hidden xl:table-cell" />
                      <SortTh k="creators" label="Creators" sort={sort} dir={dir} onSort={onSort} className="hidden lg:table-cell" />
                      <SortTh k="virality" label="Score" sort={sort} dir={dir} onSort={onSort} />
                      <th className="app-th">Stage</th>
                      <th className="app-th w-[96px]" />
                    </tr>
                  </thead>
                  <tbody className={isPlaceholderData ? "opacity-60 transition-opacity" : undefined}>
                    {pageRows.map((p, i) => (
                      <tr key={p.id ?? i} onClick={() => setSelectedProduct(p)}
                        className="group border-b border-border last:border-0 hover:bg-muted/40 cursor-pointer">
                        <td className="app-td text-center text-muted-foreground tabular-nums">{firstRow + i + 1}</td>
                        <td className="app-td max-w-[420px]">
                          <div className="flex items-center gap-3">
                            <Thumb src={p.image_storage_url || p.thumbnail_url} alt={p.product_name} />
                            <div className="min-w-0">
                              <div className="line-clamp-1 font-medium text-foreground">{p.product_name}</div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                                <span className="truncate">{leafCategory(p.category) || "Uncategorised"}</span>
                                {isNewProduct(p, 30) && <span className="shrink-0 rounded bg-muted px-1.5 text-[11px] text-foreground">New</span>}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="app-td app-num"><Price p={p} /></td>
                        <td className="app-td app-num font-medium text-foreground">{gmvLocked(p) ? <BlurredValue seed={p.id} hint={p.gmv_bucket ? `${p.gmv_bucket}. Upgrade to see the exact revenue.` : undefined} /> : <>{fmtUsd(revVal(p))}{!win && <Est p={p} />}</>}<Delta v={p.gmv_growth_pct} /></td>
                        <td className="app-td app-num">{gmvLocked(p) ? <BlurredValue seed={`${p.id}u`} fake={fakeUnits(p.id)} /> : <>{fmtNum(unitsVal(p))}{!win && <Est p={p} />}</>}</td>
                        <td className="app-td app-num hidden xl:table-cell">{fmtNum(p.video_views)}</td>
                        <td className="app-td app-num hidden lg:table-cell">{fmtNum(p.creator_count)}</td>
                        <td className="app-td app-num"><Score v={p.virality_score} /></td>
                        <td className="app-td"><StagePill phase={p.trend_phase} /></td>
                        <td className="app-td text-right">
                          <button onClick={e => openSupplier(p, e)} className="app-btn-ghost h-7 px-2.5 text-[12px] opacity-80 group-hover:opacity-100">
                            Suppliers
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {pageRows.length === 0 && (
                  <Empty>{added !== "all" || stage !== "all" ? "No products match these filters." : "No products found."}</Empty>
                )}
              </div>

              {/* Mobile list */}
              <div className="md:hidden divide-y divide-border">
                {pageRows.map((p, i) => (
                  <button key={p.id ?? i} onClick={() => setSelectedProduct(p)} className="w-full text-left px-3 py-3 flex gap-3 active:bg-muted/40">
                    <Thumb src={p.image_storage_url || p.thumbnail_url} alt={p.product_name} size={48} />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-[13px] font-medium text-foreground">{p.product_name}</div>
                      <div className="mt-1.5 flex items-center gap-3 text-[12px] tabular-nums text-muted-foreground">
                        <span className="text-foreground"><Price p={p} /></span>
                        {gmvLocked(p) ? <span className="inline-flex items-center gap-1"><BlurredValue seed={p.id} /> / {winShort}</span>
                          : <span>{fmtUsd(revVal(p))} / {winShort}{!win && isEstimated7d(p) ? " est." : ""}</span>}
                        <StagePill phase={p.trend_phase} />
                      </div>
                    </div>
                  </button>
                ))}
                {pageRows.length === 0 && <Empty>No products found.</Empty>}
              </div>

              {isFree && planKnown && (FREE_BLUR && catalogueSize
                ? <UpgradeRow text={`You're seeing ${items.length} of ${catalogueSize} products. Revenue is shown for the top ${items.filter(p => !gmvLocked(p)).length}.`} cta={`See all ${catalogueSize}`} />
                : <UpgradeRow text="The Free plan shows the top 10 products. Pro unlocks the full list and search." />)}

              {(currentPage > 1 || hasMore) && (
                <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
                  <span className="text-[12px] text-muted-foreground tabular-nums">
                    {firstRow + 1}–{firstRow + items.length}{listTotal != null ? ` of ${listTotal.toLocaleString()}` : ""}
                  </span>
                  <nav aria-label="Pages" className="flex items-center gap-1">
                    <button aria-label="Previous page" disabled={currentPage === 1} onClick={() => setCurrentPage(p => Math.max(1, p - 1))} className="app-btn-ghost h-7 w-7 px-0"><ChevronLeft className="h-3.5 w-3.5" /></button>
                    {pageWindow(currentPage, totalPages, hasMore).map((n, i) => n === "…" ? (
                      <span key={`gap${i}`} className="px-1 text-[12px] text-muted-foreground">…</span>
                    ) : (
                      <button key={n} onClick={() => setCurrentPage(n)} aria-current={n === currentPage ? "page" : undefined}
                        className={`h-7 min-w-7 rounded-md px-2 text-[12px] tabular-nums ${n === currentPage ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted"}`}>{n}</button>
                    ))}
                    <button aria-label="Next page" disabled={!hasMore} onClick={() => setCurrentPage(p => p + 1)} className="app-btn-ghost h-7 w-7 px-0"><ChevronRight className="h-3.5 w-3.5" /></button>
                  </nav>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ══ SHOPS ══ */}
      {activeTab === "shops" && (
        <div className="app-panel overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 border-b border-border p-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input value={shopSearch} onChange={e => setShopSearch(e.target.value)} placeholder="Search shops"
                className="h-8 w-full rounded-md border border-border bg-card pl-8 pr-3 text-[13px] outline-none placeholder:text-muted-foreground focus:border-foreground/40" />
            </div>
            <p className="sm:ml-auto text-[12px] text-muted-foreground">Recently launched US shops, ranked by revenue</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th className="app-th w-10 text-center">#</th>
                  <th className="app-th">Shop</th>
                  <th className="app-th">Seller type</th>
                  <th className="app-th app-num">Revenue</th>
                  <th className="app-th app-num">Items sold</th>
                  <th className="app-th app-num">Avg price</th>
                  <th className="app-th app-num">Video</th>
                  <th className="app-th app-num">Live</th>
                  <th className="app-th app-num hidden lg:table-cell">Product card</th>
                  <th className="app-th app-num hidden lg:table-cell">Affiliate</th>
                </tr>
              </thead>
              <tbody>
                {shopRows.map((s, i) => (
                  <tr key={s.id ?? i} onClick={() => setSelectedShop(s)} className="border-b border-border last:border-0 hover:bg-muted/40 cursor-pointer">
                    <td className="app-td text-center text-muted-foreground tabular-nums">{i + 1}</td>
                    <td className="app-td font-medium text-foreground whitespace-nowrap">{s.shop_name}</td>
                    <td className="app-td text-muted-foreground whitespace-nowrap">{s.seller_type ?? "—"}</td>
                    <td className="app-td app-num font-medium text-foreground">{fmtUsd(s.gmv_total)}<Delta v={s.gmv_growth_pct} /></td>
                    <td className="app-td app-num">{fmtNum(s.product_count ?? s.item_sold)}</td>
                    <td className="app-td app-num">{fmtUsd(s.avg_unit_price)}</td>
                    <td className="app-td app-num">{fmtUsd(s.video_revenue)}</td>
                    <td className="app-td app-num">{fmtUsd(s.live_revenue)}</td>
                    <td className="app-td app-num hidden lg:table-cell">{fmtUsd(s.product_card_revenue)}</td>
                    <td className="app-td app-num hidden lg:table-cell">{fmtUsd(s.affiliate_revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shopRows.length === 0 && <Empty>{shopsLoading ? "Loading shops…" : shopsError ? (isApiError(shopsError) ? shopsError.message : "Shops didn't load. Refresh the page to try again.") : shopSearch ? "No shops match this search." : "No shop data yet."}</Empty>}
          </div>
          {isFree && <UpgradeRow text="Pro unlocks every new shop with full revenue breakdowns." />}
        </div>
      )}

      {/* ══ CREATORS ══ */}
      {activeTab === "creators" && (
        <div className="app-panel overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 border-b border-border p-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input value={creatorSearch} onChange={e => setCreatorSearch(e.target.value)} placeholder="Search creators"
                className="h-8 w-full rounded-md border border-border bg-card pl-8 pr-3 text-[13px] outline-none placeholder:text-muted-foreground focus:border-foreground/40" />
            </div>
            <div className="inline-flex h-8 items-center rounded-md border border-border p-0.5">
              {[{ id: "all", l: "All" }, { id: "ugc", l: "UGC" }, { id: "aigc", l: "AI video" }].map(f => (
                <button key={f.id} onClick={() => setCreatorType(f.id)}
                  className={`h-full rounded px-2.5 text-[12px] font-medium ${creatorType === f.id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{f.l}</button>
              ))}
            </div>
            <p className="sm:ml-auto text-[12px] text-muted-foreground">Creators making shoppable videos in the US</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th className="app-th w-10 text-center">#</th>
                  <th className="app-th">Creator</th>
                  <th className="app-th">Type</th>
                  <th className="app-th app-num">Followers</th>
                  <th className="app-th app-num">Engagement</th>
                  <th className="app-th app-num hidden lg:table-cell">Avg views</th>
                  <th className="app-th app-num">GMV</th>
                  <th className="app-th app-num hidden xl:table-cell">Video GMV</th>
                  <th className="app-th app-num hidden xl:table-cell">Live GMV</th>
                  <th className="app-th app-num hidden lg:table-cell">Products</th>
                  <th className="app-th app-num hidden lg:table-cell">Conversion</th>
                  <th className="app-th text-right">Contact</th>
                </tr>
              </thead>
              <tbody>
                {creatorRows.map((c, i) => (
                  <tr key={c.id ?? i} className="border-b border-border last:border-0 hover:bg-muted/40">
                    <td className="app-td text-center text-muted-foreground tabular-nums">{i + 1}</td>
                    <td className="app-td">
                      <div className="font-medium text-foreground">{c.username}</div>
                      <div className="text-[12px] text-muted-foreground">{c.niche || "—"}</div>
                    </td>
                    <td className="app-td">
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground">{c.creator_type === "AIGC" ? "AI video" : c.creator_type ?? "—"}</span>
                    </td>
                    <td className="app-td app-num">{fmtNum(c.followers)}</td>
                    <td className="app-td app-num">{Number(c.engagement_rate) ? `${c.engagement_rate}%` : "—"}</td>
                    <td className="app-td app-num hidden lg:table-cell">{fmtNum(c.avg_views)}</td>
                    <td className="app-td app-num font-medium text-foreground">{fmtUsd(c.gmv_total)}</td>
                    <td className="app-td app-num hidden xl:table-cell">{fmtUsd(c.video_gmv)}</td>
                    <td className="app-td app-num hidden xl:table-cell">{fmtUsd(c.live_gmv)}</td>
                    <td className="app-td app-num hidden lg:table-cell">{fmtNum(c.products_promoted)}</td>
                    <td className="app-td app-num hidden lg:table-cell">{Number(c.conversion_rate) ? `${c.conversion_rate}%` : "—"}</td>
                    <td className="app-td text-right whitespace-nowrap">
                      {FREE_BLUR && c.contact_locked && c.email_masked ? (
                        <Link to="/pricing" onClick={() => track("upgrade_click", { from: "creator_contact" })} className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">{c.email_masked} <Lock className="h-3 w-3" /></Link>
                      ) : isFree || c.contact_locked ? (
                        <Link to="/pricing" onClick={() => track("upgrade_click", { from: "creator_contact" })} className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground"><Lock className="h-3 w-3" /> Pro</Link>
                      ) : c.contact_email && c.contact_email !== "null" ? (
                        <a href={`mailto:${c.contact_email}`} className="text-[12px] font-medium text-foreground underline underline-offset-2">Email</a>
                      ) : <span className="text-[12px] text-muted-foreground">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {creatorRows.length === 0 && <Empty>{creatorsLoading ? "Loading creators…" : creatorsError ? (isApiError(creatorsError) ? creatorsError.message : "Creators didn't load. Refresh the page to try again.") : creatorSearch || creatorType !== "all" ? "No creators match these filters." : "No creator data yet."}</Empty>}
          </div>
          {isFree && (FREE_BLUR && creatorsData?.total_available
            ? <UpgradeRow text={`${creatorsData?.with_email_shown ?? 0} creators with emails on this page · you're seeing ${creators.length} of ${Number(creatorsData.total_available).toLocaleString()}.`} cta="Unlock contacts" />
            : <UpgradeRow text="Pro unlocks creator contact details." />)}
        </div>
      )}

      {/* ══ PRODUCT DRAWER ══ */}
      {selectedProduct && !supplierProduct && (
        <Drawer onClose={() => setSelectedProduct(null)}>
          <DrawerHeader
            onClose={() => setSelectedProduct(null)}
            left={<Thumb src={selectedProduct.image_storage_url || selectedProduct.thumbnail_url} alt={selectedProduct.product_name} size={56} />}
            title={selectedProduct.product_name}
            sub={<div className="flex items-center gap-2"><span>{leafCategory(selectedProduct.category)}</span><StagePill phase={selectedProduct.trend_phase} /></div>}
          />
          <div className="p-5 space-y-5">
            {safeImageSrc(selectedProduct.image_storage_url || selectedProduct.thumbnail_url) && (
              <img src={safeImageSrc(selectedProduct.image_storage_url || selectedProduct.thumbnail_url)} alt={selectedProduct.product_name}
                className="w-full max-h-[320px] object-contain rounded-lg border border-border bg-muted/40"
                onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-px overflow-hidden rounded-lg border border-border bg-border [&>*]:bg-card">
              <Stat label="Price" value={<Price p={selectedProduct} />} />
              {(() => {
                const w = Number(selectedProduct.window_days);
                const short = Number.isFinite(w) && w > 0 && w < 7 ? Math.round(w) : null;
                if (gmvLocked(selectedProduct)) return (
                  <>
                    <Stat label={short ? `Revenue, ${windowText(short)}` : "Revenue, 7 days"} value={<BlurredValue seed={selectedProduct.id} />}
                      sub={<div className="text-[11px] text-muted-foreground">{selectedProduct.gmv_bucket ? `${selectedProduct.gmv_bucket} · ` : ""}<Delta v={selectedProduct.gmv_growth_pct} /></div>} />
                    <Stat label={short ? `Units, ${windowText(short)}` : "Units, 7 days"} value={<BlurredValue seed={`${selectedProduct.id}u`} fake={fakeUnits(selectedProduct.id)} />} />
                  </>
                );
                return short ? (
                  <>
                    <Stat label={`Revenue, ${windowText(short)}`} value={fmtUsd(revenueFor(selectedProduct, short))} sub={<Delta v={selectedProduct.gmv_growth_pct} />} />
                    <Stat label={`Units, ${windowText(short)}`} value={fmtNum(unitsFor(selectedProduct, short))} />
                  </>
                ) : (
                  <>
                    <Stat label={isEstimated7d(selectedProduct) ? "Revenue, 7 days (est.)" : "Revenue, 7 days"} value={fmtUsd(selectedProduct.gmv_7d)} sub={<Delta v={selectedProduct.gmv_growth_pct} />} />
                    <Stat label={isEstimated7d(selectedProduct) ? "Units, 7 days (est.)" : "Units, 7 days"} value={fmtNum(selectedProduct.units_sold_7d)} />
                  </>
                );
              })()}
              <Stat label="Video views" value={fmtNum(selectedProduct.video_views)} />
              <Stat label="Creators" value={fmtNum(selectedProduct.creator_count)} />
              <Stat label="Score" value={`${selectedProduct.virality_score ?? 0}/100`} />
              <Stat label="Ad spend" value={gmvLocked(selectedProduct) ? <BlurredValue seed={`${selectedProduct.id}a`} fake="$1.2K" /> : adSpendValue(selectedProduct) != null ? fmtUsd(adSpendValue(selectedProduct)) : "—"} />
              <Stat label="Reviews" value={fmtNum(selectedProduct.review_count)} />
              <Stat label="First seen" value={selectedProduct.first_seen_at ? new Date(selectedProduct.first_seen_at).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "—"} />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button onClick={() => openSupplier(selectedProduct)} className="app-btn h-10 flex-1"><Factory className="h-4 w-4" strokeWidth={1.75} /> Find suppliers</button>
              {safeUrl(selectedProduct.tiktok_product_url) && (
                <a href={safeUrl(selectedProduct.tiktok_product_url)} target="_blank" rel="noopener noreferrer" className="app-btn-ghost h-10 flex-1">
                  TikTok Shop page <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
              <button onClick={() => { const p = selectedProduct; setSelectedProduct(null); setListProductItem(p); }} className="app-btn-ghost h-10 flex-1">
                <ShoppingBag className="h-4 w-4" strokeWidth={1.75} /> List product
              </button>
            </div>
            {FREE_BLUR && isFree && selectedProduct.id && <SuppliersTeaser productId={String(selectedProduct.id)} />}
            {CREATORS_V2 && selectedProduct.id && <CreatorsSection productId={String(selectedProduct.id)} />}
          </div>
        </Drawer>
      )}

      {/* ══ SUPPLIER DRAWER ══ */}
      {supplierProduct && (
        <Drawer onClose={closeSupplier} width={620}>
          <DrawerHeader
            onClose={closeSupplier}
            left={<Thumb src={supplierProduct.image_storage_url || supplierProduct.thumbnail_url} alt={supplierProduct.product_name} size={44} />}
            title="Suppliers"
            sub={<span className="line-clamp-1">{supplierProduct.product_name}</span>}
          />
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex h-9 items-center rounded-md border border-border p-0.5">
                {PLATFORMS.map(pl => (
                  <button key={pl.id} disabled={supplierLoading} onClick={() => searchPlatform(pl.id)}
                    className={`h-full rounded px-3 text-[13px] font-medium transition-colors disabled:opacity-50 ${
                      supplierPlatform === pl.id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
                    {pl.label}
                  </button>
                ))}
              </div>
              {creditInfo?.credits_total != null && (
                <span className="text-[12px] text-muted-foreground tabular-nums">{creditInfo.credits_remaining ?? 0} of {creditInfo.credits_total} credits</span>
              )}
            </div>
            <p className="text-[12px] text-muted-foreground">
              Top 3 results from Alibaba/AliExpress photo search. Check the listing before ordering. A credit is only used when suppliers are found, and reopening a product you've already checked is free.
            </p>

            {!supplierPlatform && !supplierLoading && (
              <div className="rounded-lg border border-dashed border-border py-10 text-center text-[13px] text-muted-foreground">
                Choose a marketplace to see supplier results.{" "}<span className="block mt-1 text-[12px]">Amazon search is in beta.</span>
              </div>
            )}

            {supplierLoading && (
              <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Looking up suppliers…
              </div>
            )}

            {supplierError === "upgrade" && (
              <div className="rounded-lg border border-border p-4 flex items-center justify-between gap-3">
                <span className="text-[13px]">{supplierErrorText || "Supplier lookups for this product are on paid plans."}</span>
                <Link to="/pricing" onClick={() => track("upgrade_click", { from: "supplier_upgrade" })} className="app-btn">See plans</Link>
              </div>
            )}
            {supplierError === "signin" && (
              <div className="rounded-lg border border-border p-4 flex items-center justify-between gap-3">
                <span className="text-[13px]">Log in to look up suppliers. New accounts get free credits.</span>
                <Link to="/login" className="app-btn">Log in</Link>
              </div>
            )}
            {supplierError === "confirm_email" && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-1">
                <div className="text-[13px] font-medium text-amber-900">{supplierErrorText || "Confirm your email to use credits"}</div>
                <div className="text-[12px] text-amber-800">Open the confirmation link we emailed you, then try again. No credit was used.</div>
              </div>
            )}
            {supplierError === "no_credits" && (
              <div className="rounded-lg border border-border p-4 flex items-center justify-between gap-3">
                <span className="text-[13px]">
                  You've used all {creditInfo?.credits_total ?? ""} credits{creditInfo?.period_end ? `. They reset ${new Date(creditInfo.period_end).toLocaleDateString()}` : ""}.
                </span>
                <Link to="/pricing" onClick={() => track("upgrade_click", { from: "supplier_no_credits" })} className="app-btn">Upgrade</Link>
              </div>
            )}
            {supplierError && !["upgrade", "no_credits", "signin", "confirm_email"].includes(supplierError) && (
              <div className="rounded-lg border border-border bg-muted/40 p-4 text-[13px] text-foreground">{supplierError}</div>
            )}

            {supplierResults && supplierResults.length > 0 && (
              <div className="rounded-lg border border-border overflow-hidden">
                <table className="w-full">
                  <thead className="border-b border-border bg-muted/40">
                    <tr>
                      <th className="app-th">Supplier</th>
                      <th className="app-th app-num">Unit cost</th>
                      <th className="app-th app-num">Min order</th>
                      {supplierResults.some((r: any) => r?.similarity != null) && <th className="app-th app-num">Match</th>}
                      <th className="app-th app-num">Margin</th>
                      <th className="app-th" />
                    </tr>
                  </thead>
                  <tbody>
                    {supplierResults.map((s: any, i: number) => {
                      const unit = Number(s.unit_cost_min);
                      const sell = displayPrice(supplierProduct);
                      const est = Number.isFinite(unit) && unit > 0 && sell != null
                        ? calcProfit({ sellingPrice: sell, productCost: unit, referralPct: DEFAULT_REFERRAL_PCT, creatorPct: DEFAULT_CREATOR_PCT })
                        : null;
                      return (
                        <tr key={i} className="border-b border-border last:border-0 align-top">
                          <td className="app-td">
                            <div className="flex items-center gap-2.5">
                              {s.image_url && <Thumb src={s.image_url} alt={s.product_title || ""} size={36} />}
                              <div className="min-w-0">
                                <div className="line-clamp-1 font-medium text-foreground">{s.supplier_name || s.name || `Supplier ${i + 1}`}</div>
                                {s.product_title && <div className="line-clamp-1 text-[12px] text-muted-foreground">{s.product_title}</div>}
                              </div>
                            </div>
                          </td>
                          <td className="app-td app-num font-medium text-foreground">{Number.isFinite(unit) && unit > 0 ? `$${unit.toFixed(2)}` : "—"}</td>
                          <td className="app-td app-num">{s.moq ? Number(s.moq).toLocaleString() : "—"}</td>
                          {/* Photo matching is off (SOURCING_MATCHING=off): rows are unscored, so the column only shows when a score exists. */}
                          {supplierResults.some((r: any) => r?.similarity != null) && <td className="app-td app-num">{s.similarity != null ? `${Math.round(Number(s.similarity) * 100)}%` : "—"}</td>}
                          <td className="app-td app-num">
                            {est ? (
                              <>
                                <span className={est.margin >= 30 ? "app-up font-medium" : est.margin >= 15 ? "text-foreground" : "app-down"}>{est.margin.toFixed(0)}%</span>
                                <div className="text-[11px] text-muted-foreground">${est.profitPerUnit.toFixed(2)}/unit</div>
                              </>
                            ) : "—"}
                          </td>
                          <td className="app-td text-right">
                            {safeUrl(s.supplier_url) && (
                              <a href={safeUrl(s.supplier_url)} target="_blank" rel="noopener noreferrer" aria-label="Open supplier"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted hover:text-foreground">
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="border-t border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                  Margin after the 6% TikTok fee and 15% creator commission, before shipping. Order a sample before buying in bulk.
                </div>
              </div>
            )}
            {supplierResults?.length === 0 && <Empty>No suppliers found.</Empty>}
          </div>
        </Drawer>
      )}

      {/* ══ SHOP DRAWER ══ */}
      {selectedShop && (
        <Drawer onClose={() => setSelectedShop(null)} width={480}>
          <DrawerHeader onClose={() => setSelectedShop(null)} title={selectedShop.shop_name} sub={selectedShop.seller_type} />
          <div className="p-5 space-y-5">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border [&>*]:bg-card">
              <Stat label="Revenue" value={fmtUsd(selectedShop.gmv_total)} sub={<Delta v={selectedShop.gmv_growth_pct} />} />
              {/* was product_count ?? item_sold: a product count shown as "items sold" */}
              <Stat label="Items sold" value={fmtNum(selectedShop.item_sold)} />
              <Stat label="Avg unit price" value={fmtUsd(selectedShop.avg_unit_price)} />
              <Stat label="Video revenue" value={fmtUsd(selectedShop.video_revenue)} />
              <Stat label="Live revenue" value={fmtUsd(selectedShop.live_revenue)} />
              <Stat label="Product card revenue" value={fmtUsd(selectedShop.product_card_revenue)} />
              <Stat label="Own account revenue" value={fmtUsd(selectedShop.self_operated_revenue)} />
              <Stat label="Affiliate revenue" value={fmtUsd(selectedShop.affiliate_revenue)} />
              {selectedShopFootprint && <>
                <Stat label="Products in this list" value={selectedShopFootprint.count.toLocaleString()} />
                <Stat label={`Share of list revenue (${winShort})`}
                  value={selectedShopFootprint.sharePct == null ? "—" : `${selectedShopFootprint.sharePct.toFixed(1)}%`} />
              </>}
            </div>
            {safeUrl(selectedShop.shop_url) && (
              <a href={safeUrl(selectedShop.shop_url)} target="_blank" rel="noopener noreferrer" className="app-btn h-10 w-full">
                Open shop <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </Drawer>
      )}

      {listProductItem && <ListProductModal product={listProductItem} onClose={() => setListProductItem(null)} />}
    </div>
  );
};

export default Products;
