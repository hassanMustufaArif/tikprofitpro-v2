import type { Faq } from "@/seo/schema";

export const BLOG_API = "https://api.tikprofitpro.shop";

export type BlogPostSummary = {
  slug: string;
  title: string;
  meta_description: string | null;
  target_keyword?: string | null;
  category_tag?: string | null;
  feature_image?: string | null;
  word_count?: number | null;
  published_at?: string | null;
  updated_at?: string | null;
};

export type BlogPost = BlogPostSummary & {
  content_markdown: string;
  faq_json: Faq[] | { q?: string; a?: string; question?: string; answer?: string }[];
};

export const readingMinutes = (words?: number | null) => Math.max(1, Math.round((words || 0) / 220));

export const formatDate = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
};

/** FAQ entries in {q, a} form, whatever keys the row used; empty entries dropped. */
export function normalizeFaqs(raw: unknown): Faq[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((f) => {
      const o = (f || {}) as Record<string, unknown>;
      return { q: String(o.q ?? o.question ?? "").trim(), a: String(o.a ?? o.answer ?? "").trim() };
    })
    .filter((f) => f.q && f.a);
}

export const CATEGORY_LABELS: Record<string, string> = {
  fees: "Fees",
  sourcing: "Sourcing",
  creators: "Creators",
  fulfillment: "Fulfilment",
  research: "Product research",
  selling: "Selling",
  pricing: "Pricing",
};
export const categoryLabel = (c?: string | null) => (c ? CATEGORY_LABELS[c] ?? c.replace(/-/g, " ") : "Guide");

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BLOG_API}${path}`, { headers: { accept: "application/json" } });
  if (res.status === 404) throw Object.assign(new Error("not found"), { status: 404 });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export const fetchPosts = () => getJson<{ posts: BlogPostSummary[] }>("/blog/posts?limit=200").then((b) => b.posts || []);
export const fetchPost = (slug: string) => getJson<{ post: BlogPost }>(`/blog/posts/${encodeURIComponent(slug)}`).then((b) => b.post);
