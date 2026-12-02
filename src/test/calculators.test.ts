import { describe, expect, it } from "vitest";
import { affiliateEarnings, engagementRate, moneyEstimate, shopProfit } from "@/lib/calculators";
import { CATEGORIES, categoryDefaults, categoryFaqs } from "@/data/categories";
import benchmarks from "@/data/benchmarks.json";
import { VERIFIED_REFERRAL_PCT } from "@/data/sources";

describe("shopProfit", () => {
  it("subtracts cost, shipping, 6% referral fee and commission", () => {
    const r = shopProfit({ price: 30, supplierCost: 7.5, shipping: 5, referralPct: 6, affiliatePct: 10 });
    expect(r.referralFee).toBeCloseTo(1.8);
    expect(r.affiliateCommission).toBeCloseTo(3);
    expect(r.netProfit).toBeCloseTo(12.7);
    expect(r.marginPct).toBeCloseTo(42.33, 1);
    expect(r.breakEvenRoas).toBeCloseTo(30 / 12.7);
  });
  it("has no break-even ROAS when the sale already loses money", () => {
    const r = shopProfit({ price: 10, supplierCost: 9, shipping: 5, referralPct: 6, affiliatePct: 10 });
    expect(r.netProfit).toBeLessThan(0);
    expect(r.breakEvenRoas).toBeNull();
  });
  it("defaults to the verified 6% referral fee", () => {
    expect(VERIFIED_REFERRAL_PCT).toBe(6);
  });
});

describe("affiliateEarnings", () => {
  it("views x conversion x price x commission", () => {
    const r = affiliateEarnings({ price: 30, commissionPct: 15, views: 100_000, conversionPct: 0.5 });
    expect(r.orders).toBe(500);
    expect(r.gmv).toBe(15_000);
    expect(r.earnings).toBe(2_250);
    expect(r.earningsPerThousandViews).toBeCloseTo(22.5);
  });
});

describe("moneyEstimate", () => {
  it("applies the cited RPM range and the niche's per-1,000-view fee", () => {
    const r = moneyEstimate(1_000_000, "beauty");
    expect(r.crpLow).toBeCloseTo(360);
    expect(r.crpHigh).toBeCloseTo(1040);
    expect(r.sponsoredEstimate).toBeCloseTo(33_240);
  });
});

describe("engagementRate", () => {
  it("(likes + comments + shares) / followers and tier", () => {
    const r = engagementRate(50_000, 1500, 60, 40)!;
    expect(r.ratePct).toBeCloseTo(3.2);
    expect(r.tier).toBe("micro");
    expect(r.vsBenchmark).toBe("above");
    expect(engagementRate(0, 1, 1, 1)).toBeNull();
  });
});

describe("category benchmarks", () => {
  it("only categories with enough products are published", () => {
    for (const c of CATEGORIES) expect(c.n).toBeGreaterThanOrEqual(benchmarks.min_sample);
  });
  it("slugs are unique and every category has 5 FAQs and example inputs", () => {
    expect(new Set(CATEGORIES.map((c) => c.slug)).size).toBe(CATEGORIES.length);
    for (const c of CATEGORIES) {
      expect(categoryFaqs(c)).toHaveLength(5);
      expect(+categoryDefaults(c).price).toBeGreaterThan(0);
    }
  });
  it("publishes aggregates only (no product names or URLs from the source exports)", () => {
    const text = JSON.stringify(benchmarks);
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toMatch(/kalodata|fastmoss/i);
  });
});
