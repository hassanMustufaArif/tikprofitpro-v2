// Category benchmark pages (/tools/tiktok-shop-profit-calculator/:category). Numbers come from
// src/data/benchmarks.json (scripts/build-benchmarks.py); only categories with enough products
// in the data exist. Copy here is written from those numbers, never the other way round.
import benchmarks from "./benchmarks.json";
import type { Faq } from "@/seo/schema";
import { fmtInt, fmtMoney } from "@/lib/calculators";
import { VERIFIED_REFERRAL_PCT } from "./sources";

type Quart = { median: number | null; p25: number | null; p75: number | null };
export type CategoryBenchmark = {
  slug: string;
  name: string;
  path: string;
  level: number;
  parent: string | null;
  top_subcategory?: { name: string; n: number } | null;
  n: number;
  price: Quart;
  commission_pct: Quart & { n_listed: number; share_listed_pct: number | null };
  revenue_30d: Quart;
  units_30d_median: number | null;
  creators_median: number | null;
  creator_conversion_pct_median: number | null;
  rating_median: number | null;
  revenue_share_pct: { video: number | null; live: number | null; mall: number | null };
};

export const BENCHMARKS = benchmarks;
export const CATEGORIES = benchmarks.products.categories as CategoryBenchmark[];
export const OVERALL = benchmarks.products.overall as unknown as Omit<CategoryBenchmark, "slug" | "name" | "path" | "level" | "parent">;
export const DATA_WINDOW = benchmarks.products.date_ranges.join(", ").replace("~", " to ");
export const MIN_SAMPLE = benchmarks.min_sample;
export const PROFIT_TOOL_PATH = "/tools/tiktok-shop-profit-calculator";

/** Reader-facing names (the data's own names, lightly cleaned). */
const DISPLAY: Record<string, string> = {
  "beauty-personal-care": "Beauty & Personal Care",
  "phones-electronics": "Phones & Electronics",
  "kitchen-utensils-gadgets": "Kitchen Utensils & Gadgets",
  "cutlery-tableware": "Cutlery & Tableware",
};
export const displayName = (c: CategoryBenchmark) => DISPLAY[c.slug] ?? c.name;
export const categoryPath = (slug: string) => `${PROFIT_TOOL_PATH}/${slug}`;
export const findCategory = (slug?: string) => CATEGORIES.find((c) => c.slug === slug);
export const childrenOf = (slug: string) => CATEGORIES.filter((c) => c.parent === slug);
export const parentOf = (c: CategoryBenchmark) => (c.parent ? findCategory(c.parent) : undefined);

/** Short, factual seller notes per category (practical considerations, not statistics). */
const NOTES: Record<string, string> = {
  kitchenware: "Kitchen products are bulky relative to their price, so check the dimensional weight on your shipping label before you commit to a supplier.",
  "beauty-personal-care": "Beauty and grooming products often need ingredient lists and, for some items, category approval in Seller Center, so budget time for compliance checks.",
  "fashion-accessories": "In this sample the category is dominated by wigs and hair extensions, which sell at higher prices than most accessories; a scarf or hair clip will look very different.",
  health: "Supplements and wellness products usually need category approval and product documentation on TikTok Shop, and claims in creator videos are reviewed closely.",
  "pet-supplies": "Pet products span light accessories and heavy consumables, so shipping per unit varies more here than in most categories.",
  "phones-electronics": "Phone accessories compete hard on price; check certifications (for chargers and batteries) and the return rate before you scale.",
  drinkware: "Drinkware is fragile and often sold in sets, so packaging and breakage refunds belong in your cost per unit.",
  "kitchen-utensils-gadgets": "Gadgets that demonstrate well on video tend to suit creator content; keep an eye on unit cost because prices in this group sit low.",
  "kitchen-knives": "Knives can face shipping and age-related restrictions; confirm TikTok Shop's policy for bladed items before you list.",
  "cutlery-tableware": "Tableware sets are heavy and breakable, so add packaging and a breakage allowance to your shipping cost.",
  "dog-cat-furniture": "Cat trees and beds are large parcels: a low supplier price can be wiped out by the shipping label.",
  cookware: "Cookware in this sample sells at a higher price than other kitchen groups and leans on LIVE selling more than any other category here.",
  "dog-cat-grooming": "Grooming tools are light and demonstrate well on video, which keeps shipping per unit low.",
  "dog-cat-litter": "Litter is heavy; model shipping per unit carefully, as it can be the largest cost after the product itself.",
  bakeware: "Bakeware ships flat or nested, but sets add weight; check the label cost for the full set you plan to sell.",
  "dog-cat-accessories": "Collars, leashes and bowls are light and easy to ship, so supplier cost and commission drive most of the margin.",
};
export const categoryNote = (c: CategoryBenchmark) => NOTES[c.slug] ?? "";

const pick = (cands: string[], min: number, max: number) => cands.find((t) => t.length >= min && t.length <= max) ?? cands[0];

export function categoryTitle(c: CategoryBenchmark): string {
  const n = displayName(c);
  return pick(
    [
      `TikTok Shop ${n} Profit Calculator | TikProfitPro`,
      `${n} Profit Calculator for TikTok Shop | TikProfitPro`,
      `TikTok Shop ${n} Profit Calculator (Free, 2026)`,
      `${n} Profit Calculator for TikTok Shop Sellers`,
      `${n} Profit Calculator: TikTok Shop Margins`,
      `${n} Profit and Margin Calculator: TikTok Shop`,
      `${n} Profit Calculator: TikTok Shop`,
      `${n} Profit Calculator for TikTok`,
    ],
    50,
    60,
  );
}

export function categoryDescription(c: CategoryBenchmark): string {
  const n = displayName(c);
  const price = fmtMoney(c.price.median ?? 0);
  const com = `${c.commission_pct.median}%`;
  return pick(
    [
      `Free ${n} profit calculator for TikTok Shop: ${price} median price and ${com} median affiliate commission across ${c.n} top products, with margin and ROAS.`,
      `Free TikTok Shop ${n} profit calculator: median price ${price}, median affiliate commission ${com} in ${c.n} top products, plus margin and ROAS.`,
      `Free TikTok Shop ${n} profit calculator: median price ${price}, median affiliate commission ${com} across ${c.n} top-selling products, margin and break-even ROAS.`,
      `${n} on TikTok Shop: median price ${price} and ${com} median creator commission in ${c.n} top products. Free profit, margin and break-even ROAS calculator.`,
      `${n} on TikTok Shop: ${price} median price, ${com} median commission across ${c.n} top sellers. Work out profit per unit, margin and break-even ROAS for free.`,
      `See ${n} benchmarks for TikTok Shop (${price} median price, ${com} median commission, ${c.n} top products) and calculate your profit, margin and ROAS.`,
      `${n} benchmarks for TikTok Shop sellers: median price ${price}, median affiliate commission ${com} from ${c.n} top products. Free profit and margin calculator.`,
      `${n} TikTok Shop benchmarks: ${price} median price, ${com} median commission, ${c.n} top products. Free calculator for profit, margin and break-even ROAS.`,
      `${n} on TikTok Shop: ${price} median price, ${com} median commission (${c.n} top products). Free profit, margin and break-even ROAS calculator.`,
      `${n}: ${price} median price, ${com} median commission in ${c.n} top TikTok Shop products. Free calculator for profit, margin and ROAS.`,
    ],
    145,
    155,
  );
}

export function categoryFaqs(c: CategoryBenchmark): Faq[] {
  const n = displayName(c);
  const rs = c.revenue_share_pct;
  const lead = (rs.video ?? 0) >= (rs.live ?? 0) ? "shoppable videos" : "LIVE streams";
  return [
    {
      q: `What is the average price of ${n} products on TikTok Shop?`,
      a: `In our sample of ${c.n} top-selling ${n} products on TikTok Shop US (${DATA_WINDOW}), the median average selling price was ${fmtMoney(c.price.median ?? 0)}, and the middle half sold between ${fmtMoney(c.price.p25 ?? 0)} and ${fmtMoney(c.price.p75 ?? 0)}.`,
    },
    {
      q: `What affiliate commission do ${n} sellers offer on TikTok Shop?`,
      a: `${c.commission_pct.share_listed_pct}% of the ${c.n} products listed an open affiliate commission. Among those, the median was ${c.commission_pct.median}% (middle half ${c.commission_pct.p25}% to ${c.commission_pct.p75}%). TikTok lets sellers set any rate from 1% to 80%.`,
    },
    {
      q: `What fee does TikTok Shop charge on ${n}?`,
      a: `TikTok Shop US charges a ${VERIFIED_REFERRAL_PCT}% referral fee on most categories, including this one, calculated on the sale price plus any shipping the buyer pays, minus seller discounts. Payment processing is included; there is no separate transaction fee.`,
    },
    {
      q: `Do ${n} products sell more through videos or LIVE?`,
      a: `Across the sample, ${rs.video}% of revenue came from videos, ${rs.live}% from LIVE and ${rs.mall}% from the Shop tab and product cards, so ${lead} drove the largest share for ${n}.`,
    },
    {
      q: `How do I calculate profit on a ${n} product?`,
      a: `Subtract your supplier cost, shipping per unit, the ${VERIFIED_REFERRAL_PCT}% referral fee and the affiliate commission from the selling price. The calculator above does this and also shows margin and the break-even ROAS for ads. Use your own supplier quote: we do not publish a supplier-cost benchmark.`,
    },
  ];
}

/** Example inputs for a category page. Price and commission are the category medians; the
 * supplier cost and shipping are placeholders for the reader to replace (no benchmark exists). */
export function categoryDefaults(c: CategoryBenchmark) {
  const price = c.price.median ?? 0;
  return {
    price: price.toFixed(2),
    affiliatePct: String(c.commission_pct.median ?? 10),
    supplierCost: (Math.round(price * 0.25 * 100) / 100).toFixed(2),
    shipping: "5.00",
  };
}

export const categorySummaryRow = (c: CategoryBenchmark) => ({
  name: displayName(c),
  n: c.n,
  price: fmtMoney(c.price.median ?? 0),
  priceRange: `${fmtMoney(c.price.p25 ?? 0)} to ${fmtMoney(c.price.p75 ?? 0)}`,
  commission: c.commission_pct.median != null ? `${c.commission_pct.median}%` : "n/a",
  revenue: fmtMoney(c.revenue_30d.median ?? 0, 0),
  units: fmtInt(c.units_30d_median ?? 0),
  video: `${c.revenue_share_pct.video}%`,
  live: `${c.revenue_share_pct.live}%`,
  creators: fmtInt(c.creators_median ?? 0),
});
