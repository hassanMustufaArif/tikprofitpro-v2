import { describe, expect, it } from "vitest";
import { STATIC_ROUTES } from "@/seo/routes";
import { allPageMeta } from "@/seo/allPageMeta";
import { canonicalUrl } from "@/seo/site";
import { prerenderPaths, sitemapEntries } from "@/seo/prerenderManifest";
import benchmarks from "@/data/benchmarks.json";

const metas = allPageMeta();

describe("route metadata", () => {
  it("covers every static route", () => {
    for (const path of Object.keys(STATIC_ROUTES)) expect(metas.some((m) => m.path === path)).toBe(true);
  });

  it.each(metas.map((m) => [m.path, m] as const))("%s: title 50-60 chars, description 145-155 chars", (_p, m) => {
    expect(m.title.length, `title "${m.title}"`).toBeGreaterThanOrEqual(50);
    expect(m.title.length, `title "${m.title}"`).toBeLessThanOrEqual(60);
    expect(m.description.length, `description "${m.description}"`).toBeGreaterThanOrEqual(145);
    expect(m.description.length, `description "${m.description}"`).toBeLessThanOrEqual(155);
  });

  it("titles are unique", () => {
    const seen = new Map<string, string>();
    for (const m of metas) {
      expect(seen.get(m.title), `${m.path} repeats the title of ${seen.get(m.title)}`).toBeUndefined();
      seen.set(m.title, m.path);
    }
  });

  it("descriptions are unique", () => {
    const seen = new Map<string, string>();
    for (const m of metas) {
      expect(seen.get(m.description), `${m.path} repeats the description of ${seen.get(m.description)}`).toBeUndefined();
      seen.set(m.description, m.path);
    }
  });

  it("the report description's sample size matches the benchmark data", () => {
    expect(STATIC_ROUTES["/reports/tiktok-shop-profit-benchmarks"].description).toContain(`${benchmarks.products.rows} top-selling`);
  });

  it("canonicals use the served trailing-slash form", () => {
    expect(canonicalUrl("/")).toBe("https://tikprofitpro.shop/");
    expect(canonicalUrl("/pricing")).toBe("https://tikprofitpro.shop/pricing/");
    expect(canonicalUrl("/pricing/")).toBe("https://tikprofitpro.shop/pricing/");
  });

  it("the sitemap lists only prerendered, indexable pages", () => {
    const rendered = new Set(prerenderPaths([]));
    for (const e of sitemapEntries([])) {
      expect(rendered.has(e.path), e.path).toBe(true);
      const m = metas.find((x) => x.path === e.path);
      expect(m?.noindex, e.path).not.toBe(true);
    }
  });
});
