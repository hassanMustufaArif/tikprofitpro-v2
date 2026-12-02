// Pure maths for the free calculators. No benchmark numbers live here: they come from
// src/data/benchmarks.json (our data) and src/data/sources.ts (cited public sources).
import { calcProfit } from "@/lib/fees";
import { CRP_RPM_RANGE, KOLECT_NICHES, KOLECT_TIERS, type FollowerTier } from "@/data/sources";

const num = (v: unknown) => {
  const x = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(x) ? x : 0;
};

export type ShopProfitInput = {
  price: number;
  supplierCost: number;
  shipping: number;
  referralPct: number;
  affiliatePct: number;
};

export type ShopProfitResult = {
  referralFee: number;
  affiliateCommission: number;
  netProfit: number;
  marginPct: number;
  /** Revenue / ad spend at which ads eat the whole profit. null when there is no profit to spend. */
  breakEvenRoas: number | null;
  breakEvenPrice: number | null;
};

/**
 * Profit per unit before ads. The referral fee is charged on the selling price (TikTok's base also
 * adds any shipping the buyer pays; this calculator assumes free shipping to the buyer).
 */
export function shopProfit(i: ShopProfitInput): ShopProfitResult {
  const r = calcProfit({
    sellingPrice: num(i.price),
    productCost: num(i.supplierCost),
    shippingCost: num(i.shipping),
    referralPct: num(i.referralPct),
    creatorPct: num(i.affiliatePct),
  });
  const price = num(i.price);
  return {
    referralFee: r.referralFee,
    affiliateCommission: r.creatorCommission,
    netProfit: r.profitPerUnit,
    marginPct: r.margin,
    breakEvenRoas: r.profitPerUnit > 0 ? price / r.profitPerUnit : null,
    breakEvenPrice: r.breakEvenPrice,
  };
}

export type AffiliateInput = { price: number; commissionPct: number; views: number; conversionPct: number };
export type AffiliateResult = { orders: number; gmv: number; earnings: number; earningsPerThousandViews: number };

/** Creator earnings: views x conversion rate = orders; orders x price = GMV; GMV x commission. */
export function affiliateEarnings(i: AffiliateInput): AffiliateResult {
  const views = Math.max(0, num(i.views));
  const orders = (views * Math.max(0, num(i.conversionPct))) / 100;
  const gmv = orders * Math.max(0, num(i.price));
  const earnings = (gmv * Math.max(0, num(i.commissionPct))) / 100;
  return { orders, gmv, earnings, earningsPerThousandViews: views > 0 ? (earnings / views) * 1000 : 0 };
}

export type MoneyResult = {
  crpLow: number;
  crpHigh: number;
  sponsoredEstimate: number;
  nicheLabel: string;
  perThousandViews: number;
};

/**
 * Estimates only. Creator Rewards: qualified views x the reported RPM range (TikTok publishes no
 * rate; only original videos of 1 minute+ from eligible accounts earn). Sponsored post: typical views
 * x Kolect's agreed fee per 1,000 average views for the niche.
 */
export function moneyEstimate(views: number, nicheId: string): MoneyResult {
  const v = Math.max(0, num(views));
  const niche = KOLECT_NICHES.find((n) => n.id === nicheId) ?? KOLECT_NICHES[0];
  return {
    crpLow: (v / 1000) * CRP_RPM_RANGE.low,
    crpHigh: (v / 1000) * CRP_RPM_RANGE.high,
    sponsoredEstimate: (v / 1000) * niche.perThousandViews,
    nicheLabel: niche.label,
    perThousandViews: niche.perThousandViews,
  };
}

export type EngagementResult = {
  ratePct: number;
  tier: FollowerTier;
  tierLabel: string;
  benchmarkPct: number;
  vsBenchmark: "above" | "around" | "below";
};

/** Engagement rate = (likes + comments + shares) / followers, compared with Kolect's tier median. */
export function engagementRate(followers: number, likes: number, comments: number, shares: number): EngagementResult | null {
  const f = num(followers);
  if (f <= 0) return null;
  const rate = ((num(likes) + num(comments) + num(shares)) / f) * 100;
  const t = KOLECT_TIERS.find((x) => f >= x.min && f < x.max) ?? KOLECT_TIERS[KOLECT_TIERS.length - 1];
  const ratio = rate / t.engagementPerFollowerPct;
  return {
    ratePct: rate,
    tier: t.tier,
    tierLabel: t.label,
    benchmarkPct: t.engagementPerFollowerPct,
    vsBenchmark: ratio >= 1.2 ? "above" : ratio <= 0.8 ? "below" : "around",
  };
}

export const fmtMoney = (v: number, digits = 2) =>
  `${v < 0 ? "-" : ""}$${new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(v))}`;
export const fmtInt = (v: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(v);
export const fmtPct = (v: number, digits = 1) => `${v.toFixed(digits)}%`;
