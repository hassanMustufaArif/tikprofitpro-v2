// Which URLs the build prerenders and lists in sitemap.xml. Used by scripts/prerender.mjs through
// the SSR bundle, so the sitemap can never list a page the build did not render.
import { STATIC_ROUTES, type ChangeFreq } from "./routes";

export type PostRef = { slug: string; updated_at?: string | null; published_at?: string | null };
export type SitemapEntry = { path: string; priority: number; changefreq: ChangeFreq; lastmod?: string };

/** Extra prerendered routes with metadata outside STATIC_ROUTES (filled in by later modules). */
const dynamicEntries = (posts: PostRef[]): SitemapEntry[] => [
  ...posts.map((p) => ({
    path: `/blog/${p.slug}`,
    priority: 0.7,
    changefreq: "monthly" as const,
    lastmod: (p.updated_at || p.published_at || undefined)?.slice(0, 10),
  })),
];

export function prerenderPaths(posts: PostRef[] = []): string[] {
  const statics = Object.entries(STATIC_ROUTES)
    .filter(([, m]) => m.prerender !== false)
    .map(([p]) => p);
  return [...statics, ...dynamicEntries(posts).map((e) => e.path), ...EXTRA_PRERENDER];
}

/** Routes rendered but kept out of the sitemap (noindex), e.g. the embed widget. */
const EXTRA_PRERENDER: string[] = [];

export function sitemapEntries(posts: PostRef[] = []): SitemapEntry[] {
  const statics: SitemapEntry[] = Object.entries(STATIC_ROUTES)
    .filter(([, m]) => !m.noindex && !m.canonicalPath)
    .map(([path, m]) => ({ path, priority: m.priority, changefreq: m.changefreq }));
  return [...statics, ...dynamicEntries(posts)];
}
