/* Number and text formatters shared by the research pages (products, shops, creators, drawers). */

/** 1234 -> "1.2K", 2_500_000 -> "2.5M"; zero / missing -> "—". */
export const fmtNum = (n: unknown): string => {
  const v = Number(n);
  if (n == null || !Number.isFinite(v) || v === 0) return "—";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return Math.round(v).toLocaleString();
};

/** Dollars: "$2.15M", "$222.5K", "$12.34"; zero / missing -> "—". */
export const fmtUsd = (n: unknown): string => {
  const v = Number(n);
  if (n == null || !Number.isFinite(v) || v === 0) return "—";
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
};

/** Signed percentage ("+12.0%", "-140%"), or null for zero / missing. */
export const fmtPct = (n: unknown): string | null => {
  const v = Number(n);
  if (n == null || !Number.isFinite(v) || v === 0) return null;
  return `${v > 0 ? "+" : ""}${v >= 100 || v <= -100 ? Math.round(v) : v.toFixed(1)}%`;
};

/** Compact whole counts for followers / views: "48K", "1.2M", "310"; zero / missing -> "—". */
export const fmtCount = (n: unknown): string => {
  const v = Number(n);
  if (n == null || !Number.isFinite(v) || v <= 0) return "—";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}K`;
  return String(Math.round(v));
};

/** Last segment of a "A > B > C" category path. */
export const leafCategory = (c?: string | null): string =>
  (c ?? "").split(">").map((s) => s.trim()).filter(Boolean).pop() ?? "";

/** Lower bound of a server score band ("80+", "65-79", "50-64", "<50"), for sorting and the score bar. */
export const bandFloor = (band: unknown): number | null => {
  if (typeof band !== "string" || !band.trim()) return null;
  const b = band.trim();
  if (b.startsWith("<")) return 0;
  const n = parseInt(b, 10);
  return Number.isFinite(n) ? n : null;
};
