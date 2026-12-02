/* Server-side paging for the product list. Logic only (no React). */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- product rows are untyped across the app
type Row = any;
export const PAGE_SIZE = 25;

export const rowsOf = (res: Row): Row[] => (Array.isArray(res) ? res : Array.isArray(res?.products) ? res.products : []);

/** The server's sort keys (GET /products and /search ?sort=). */
export type ServerSort = "virality_score" | "gmv_7d" | "growth" | "launch_date";
export type SortDir = "asc" | "desc";

/** UI sort -> server sort. Price / units / views / creators have no server sort, so they are not sortable. */
export const SORT_PARAM = {
  virality: "virality_score",
  gmv: "gmv_7d",
  growth: "growth",
  launched: "launch_date",
} as const satisfies Record<string, ServerSort>;

export type ProductPageRequest = {
  page: number; pageSize?: number; stage?: string; search?: string;
  /** Omitted (or virality_score desc) = the server's default order, which also breaks score ties by revenue. */
  sort?: ServerSort | null; dir?: SortDir;
  /** Only products launched in the last N days (server: launched_within). */
  launchedWithin?: number | null;
};

/** The sort / launch params alone (shared by /products and /search). Older APIs ignore them. */
export function sortParams({ sort, dir = "desc", launchedWithin }: Pick<ProductPageRequest, "sort" | "dir" | "launchedWithin">): Record<string, string> {
  const params: Record<string, string> = {};
  if (sort && !(sort === "virality_score" && dir === "desc")) {
    params.sort = sort;
    params.dir = dir;
  }
  if (launchedWithin && launchedWithin > 0) params.launched_within = String(Math.floor(launchedWithin));
  return params;
}

/** Query params for one page of /products (or /search when `search` is set). */
export function productPageParams({ page, pageSize = PAGE_SIZE, stage, search, sort, dir, launchedWithin }: ProductPageRequest): Record<string, string> {
  const params: Record<string, string> = {
    limit: String(pageSize),
    offset: String(Math.max(0, (Math.max(1, page) - 1) * pageSize)),
  };
  if (search) params.q = search;
  // /products filters stages in the DB (trend_phase); /search has no stage filter.
  else if (stage && stage !== "all") params.trend_phase = stage;
  return { ...params, ...sortParams({ sort, dir, launchedWithin }) };
}

export type ProductPage = {
  rows: Row[];
  /** Total rows for this filter, when known (server `total_available`, or exact from a short page). */
  total: number | null;
  /** True when another page exists. */
  hasMore: boolean;
  plan: string | null;
  /** Offset this page starts at (rows numbered from offset + 1). */
  offset: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw: any;
};

/**
 * Reads one page. `total_available` comes from the server; an older API without it falls back to the
 * rows on hand: a short page means we know the exact total, a full page means "at least one more page".
 */
export function readProductPage(res: Row, offset: number, pageSize = PAGE_SIZE): ProductPage {
  const rows = rowsOf(res);
  const plan = typeof res?.plan === "string" ? res.plan : null;
  const serverTotal = Number(res?.total_available);
  const known = res?.total_available != null && Number.isFinite(serverTotal) && serverTotal >= 0;
  if (plan === "free") {
    // Free gets one fixed list (top N). total_available there is the size of the catalogue behind the
    // cap (shown as "10 of N"), not a pagination total.
    return { rows, total: rows.length, hasMore: false, plan, offset: 0, raw: res };
  }
  if (known) {
    const total = Math.max(serverTotal, offset + rows.length);
    return { rows, total, hasMore: offset + rows.length < total, plan, offset, raw: res };
  }
  if (rows.length < pageSize) return { rows, total: offset + rows.length, hasMore: false, plan, offset, raw: res };
  return { rows, total: null, hasMore: true, plan, offset, raw: res };
}

/**
 * "of N" for Free: the catalogue size behind the cap, only when it is bigger than what is shown.
 * The current API sends it as `catalogue_total` (its Free `total_available` is capped at the Free limit);
 * the previous API sent the catalogue size in `total_available`.
 */
export function catalogueTotal(res: Row, shown: number): number | null {
  for (const v of [res?.catalogue_total, res?.total_available]) {
    const n = Number(v);
    if (v != null && Number.isFinite(n) && n > shown) return n;
  }
  return null;
}

/**
 * Windowed page list: 1 … n-1 n n+1 … N. With an unknown total (older API), pages up to current+1.
 * Returns numbers and "…" gaps.
 */
export function pageWindow(current: number, totalPages: number | null, hasMore = false, radius = 1): (number | "…")[] {
  const last = totalPages ?? (hasMore ? current + 1 : current);
  const pages = new Set<number>([1, last]);
  for (let p = current - radius; p <= current + radius; p++) if (p >= 1 && p <= last) pages.add(p);
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0) {
      const gap = p - sorted[i - 1];
      if (gap === 2) out.push(sorted[i - 1] + 1);
      else if (gap > 2) out.push("…");
    }
    out.push(p);
  });
  return out;
}

const shopKey = (s: unknown) => (s ?? "").toString().split(/\s+/).filter(Boolean).join(" ").toLowerCase();

/**
 * A shop's footprint in a list of product rows (same matching as the API's shop filter:
 * shop name, case- and space-insensitive). revenueOf decides which revenue figure is summed so the
 * share uses the same numbers as the table. Null when the shop has no product in the list.
 */
export function shopFootprint(items: Row[], shopName: unknown, revenueOf: (p: Row) => number | null) {
  const key = shopKey(shopName);
  if (!key) return null;
  let count = 0, revenue = 0, total = 0;
  for (const p of items ?? []) {
    const r = Number(revenueOf(p)) || 0;
    total += r;
    if (shopKey(p?.shop_name) === key) { count += 1; revenue += r; }
  }
  if (!count) return null;
  return { count, revenue, sharePct: total > 0 ? (revenue / total) * 100 : null };
}
