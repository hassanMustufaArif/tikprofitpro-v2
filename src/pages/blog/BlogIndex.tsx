import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import ToolLayout from "@/components/tools/ToolLayout";
import { Bluf, ProductsCta, TOOL_LINKS } from "@/components/tools/parts";
import { usePrerenderData } from "@/lib/prerenderData";
import { categoryLabel, fetchPosts, formatDate, readingMinutes, type BlogPostSummary } from "@/lib/blog";
import { href } from "@/seo/site";
import { safeImage } from "@/lib/markdown";

const PILLARS = [
  { path: "/reports/tiktok-shop-profit-benchmarks", title: "TikTok Shop Profit Margin & Creator Commission Benchmarks", blurb: "Category prices, commissions and channel mix, with method and sources." },
  { path: "/tools/tiktok-shop-profit-calculator", title: "TikTok Shop profit calculator and fee guide", blurb: "The 6% referral fee, the 8% rumour checked, and profit per unit." },
  { path: "/tools/tiktok-affiliate-commission-calculator", title: "TikTok Shop affiliate commission rates by category", blurb: "Median listed commissions and what a creator earns per 1,000 views." },
];

export default function BlogIndex() {
  const prerendered = usePrerenderData<BlogPostSummary[]>("blogPosts");
  const { data: posts = [], isLoading, isError } = useQuery({
    queryKey: ["blog-posts"],
    queryFn: fetchPosts,
    initialData: prerendered,
    // Prerendered list is from build time: refresh once on load so newer posts appear.
    initialDataUpdatedAt: 0,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const cats = useMemo(() => Array.from(new Set(posts.map((p) => p.category_tag).filter(Boolean))) as string[], [posts]);
  const shown = posts.filter((p) =>
    (cat === "all" || p.category_tag === cat) &&
    (!q.trim() || `${p.title} ${p.meta_description ?? ""} ${p.target_keyword ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())));

  return (
    <ToolLayout crumbs={[{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }]}>
      <h1 className="mt-4 text-[36px] md:text-[48px] font-semibold leading-[1.05] tracking-[-0.04em]">TikTok Shop Seller Guides</h1>
      <Bluf>Practical guides for US TikTok Shop sellers from the TikProfitPro Data Research Team: fees, sourcing, creators and pricing, built on TikTok's published fee rules and TikProfitPro product data, and linked to free calculators so you can check every number yourself.</Bluf>

      <section className="mt-10" aria-labelledby="pillars">
        <h2 id="pillars" className="text-[22px] font-semibold tracking-[-0.02em]">Start here: pillar guides</h2>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {PILLARS.map((p) => (
            <li key={p.path} className="mk-card p-5">
              <h3 className="text-[16px] font-semibold leading-snug"><Link to={href(p.path)} className="hover:underline">{p.title}</Link></h3>
              <p className="mt-2 text-[14px] mk-muted">{p.blurb}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12" aria-labelledby="latest">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <h2 id="latest" className="text-[22px] font-semibold tracking-[-0.02em]">Latest guides</h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="blog-search">Search guides</label>
            <input id="blog-search" type="search" placeholder="Search guides" value={q} onChange={(e) => setQ(e.target.value)}
              className="h-10 rounded-full border border-[#E1E1E5] px-4 text-[14px]" />
          </div>
        </div>
        {cats.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
            {["all", ...cats].map((c) => (
              <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c}
                className={`rounded-full border px-3 py-1 text-[13px] ${cat === c ? "border-[#0B0B0C] bg-[#0B0B0C] text-white" : "border-[#E9E9EC]"}`}>
                {c === "all" ? "All" : categoryLabel(c)}
              </button>
            ))}
          </div>
        )}
        {shown.length > 0 ? (
          <ul className="mt-6 divide-y divide-[#ECECEE] border-y border-[#ECECEE]">
            {shown.map((p) => (
              <li key={p.slug} className="py-5 flex flex-col-reverse gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] uppercase tracking-wide mk-muted">{categoryLabel(p.category_tag)} · {formatDate(p.published_at)} · {readingMinutes(p.word_count)} min read</div>
                  <h3 className="mt-1 text-[19px] font-semibold leading-snug"><Link to={href(`/blog/${p.slug}`)} className="hover:underline">{p.title}</Link></h3>
                  {p.meta_description && <p className="mt-1 text-[15px] text-[#55595F]">{p.meta_description}</p>}
                </div>
                {safeImage(p.feature_image) && (
                  <Link to={href(`/blog/${p.slug}`)} tabIndex={-1} aria-hidden="true" className="shrink-0 sm:w-[220px]">
                    <img src={safeImage(p.feature_image)!} alt="" loading="lazy" decoding="async" width={440} height={231}
                      className="w-full rounded-xl border border-[#E9E9EC] object-cover aspect-[40/21]" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6 rounded-xl bg-[#F5F5F6] p-5 text-[15px] text-[#55595F]">
            {isLoading ? "Loading guides..." : isError && !posts.length ? "Guides are being prepared. In the meantime, the pillar guides above and the free calculators below answer the most common questions."
              : posts.length ? "No guides match that search." : "New guides are on the way. Start with the pillar guides above."}
          </p>
        )}
      </section>

      <ProductsCta />
      <section className="mt-12" aria-labelledby="tools">
        <h2 id="tools" className="text-[22px] font-semibold tracking-[-0.02em]">Free TikTok Shop calculators</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {TOOL_LINKS.map((t) => (
            <li key={t.path}><Link to={href(t.path)} className="font-medium underline-offset-2 hover:underline">{t.label}</Link><span className="block text-[13px] mk-muted">{t.blurb}</span></li>
          ))}
        </ul>
      </section>
    </ToolLayout>
  );
}
