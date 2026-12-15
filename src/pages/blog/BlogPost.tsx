import { Fragment } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import ToolLayout from "@/components/tools/ToolLayout";
import SEOHead from "@/components/SEOHead";
import { FaqBlock, ProductsCta, TOOL_LINKS } from "@/components/tools/parts";
import NotFound from "@/pages/NotFound";
import { usePrerenderData } from "@/lib/prerenderData";
import { renderMarkdown, safeImage } from "@/lib/markdown";
import { categoryLabel, fetchPost, formatDate, normalizeFaqs, readingMinutes, type BlogPost as Post, type BlogPostSummary } from "@/lib/blog";
import { articleLd, breadcrumbLd, faqLd } from "@/seo/schema";
import { href } from "@/seo/site";

function CalculatorCta() {
  return (
    <aside className="my-8 rounded-2xl border border-[#E9E9EC] bg-[#F5F5F6] p-5" aria-label="Free profit calculator">
      <p className="text-[16px] font-semibold">Check the numbers for your own product</p>
      <p className="mt-1 text-[14px] text-[#55595F]">Enter price, supplier cost, shipping and commission to see net profit, margin and break-even ROAS after TikTok's 6% referral fee.</p>
      <Link to={href("/tools/tiktok-shop-profit-calculator")} className="mk-btn-primary mt-3 !h-10 !px-5 !text-[14px]">Open the free profit calculator</Link>
    </aside>
  );
}

export default function BlogPost() {
  const { slug = "" } = useParams();
  const prerendered = usePrerenderData<Post>("blogPost");
  const related = usePrerenderData<BlogPostSummary[]>("blogPosts") ?? [];
  const initial = prerendered && prerendered.slug === slug ? prerendered : undefined;
  const { data: post, isLoading, error } = useQuery({
    queryKey: ["blog-post", slug],
    queryFn: () => fetchPost(slug),
    initialData: initial,
    staleTime: 5 * 60_000,
    retry: (n, e) => (e as { status?: number })?.status !== 404 && n < 1,
  });

  if (!post) {
    if (isLoading) return <ToolLayout crumbs={[{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }]}><p className="mt-10 mk-muted">Loading guide...</p></ToolLayout>;
    if ((error as { status?: number })?.status === 404 || error) return <NotFound />;
    return <NotFound />;
  }

  const path = `/blog/${post.slug}`;
  const { blocks, headings } = renderMarkdown(post.content_markdown);
  const heroSrc = safeImage(post.feature_image);
  const faqs = normalizeFaqs(post.faq_json);
  const crumbs = [{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: post.title, path }];
  const description = post.meta_description || post.title;
  // Mid-article CTA: before the H2 closest to the middle of the article.
  const h2Idx = blocks.map((b, i) => (b.startsWith("<h2") ? i : -1)).filter((i) => i > 0);
  const ctaAt = h2Idx.length ? h2Idx[Math.floor(h2Idx.length / 2)] : Math.floor(blocks.length / 2);

  return (
    <ToolLayout crumbs={crumbs}>
      <SEOHead title={post.title} description={description} path={path} type="article" image={post.feature_image}
        publishedTime={post.published_at} modifiedTime={post.updated_at}
        jsonLd={[
          articleLd({ headline: post.title, description, path, datePublished: post.published_at, dateModified: post.updated_at,
            image: post.feature_image, keywords: post.target_keyword, section: categoryLabel(post.category_tag), author: "Muhammad Arif" }),
          ...(faqs.length ? [faqLd(faqs)] : []),
          breadcrumbLd(crumbs),
        ]} />
      <article>
        <header className="mt-4">
          <div className="text-[12px] uppercase tracking-wide mk-muted">{categoryLabel(post.category_tag)} · {readingMinutes(post.word_count)} min read</div>
          <h1 className="mt-2 text-[34px] md:text-[44px] font-semibold leading-[1.08] tracking-[-0.035em]">{post.title}</h1>
          <p className="mt-3 text-[14px] mk-muted">
            Published <time dateTime={post.published_at ?? undefined}>{formatDate(post.published_at)}</time>
            {post.updated_at && post.updated_at.slice(0, 10) !== (post.published_at ?? "").slice(0, 10) && <> · Updated <time dateTime={post.updated_at}>{formatDate(post.updated_at)}</time></>}
          </p>
        </header>

        {heroSrc && (
          <img src={heroSrc} alt={post.title} width={1600} height={840} fetchPriority="high" decoding="async"
            className="mt-6 w-full rounded-2xl border border-[#E9E9EC] object-cover aspect-[40/21]" />
        )}

        <div className="mt-6 rounded-2xl border border-[#E9E9EC] p-5 text-[14px] leading-relaxed text-[#2A2C30]" aria-label="About this guide">
          <p><strong>Written by Muhammad Arif</strong>, founder of TikProfitPro — based on live TikTok Shop &amp; supplier margin analytics.</p>
          <p className="mt-1 text-[#55595F]">Fee figures follow TikTok Shop's US Seller University tables; product figures come from the TikProfitPro product database. Check your own settlement statement before acting on any number.</p>
        </div>

        {headings.length > 2 && (
          <nav className="mt-6 rounded-2xl bg-[#F5F5F6] p-5" aria-label="Table of contents">
            <p className="text-[14px] font-semibold">In this guide</p>
            <ol className="mt-2 space-y-1 text-[14px]">
              {headings.map((h) => (
                <li key={h.id} className={h.level === 3 ? "pl-4" : ""}><a href={`#${h.id}`} className="hover:underline">{h.text}</a></li>
              ))}
            </ol>
          </nav>
        )}

        <div className="blog-body mt-8">
          {blocks.map((b, i) => (
            <Fragment key={i}>
              {i === ctaAt && <CalculatorCta />}
              <div dangerouslySetInnerHTML={{ __html: b }} />
            </Fragment>
          ))}
        </div>
      </article>

      {faqs.length > 0 && <FaqBlock faqs={faqs} />}
      <ProductsCta />

      <section className="mt-14" aria-labelledby="related">
        <h2 id="related" className="text-[22px] font-semibold tracking-[-0.02em]">Related Guides &amp; Calculators</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {related.filter((r) => r.slug !== post.slug).slice(0, 4).map((r) => (
            <li key={r.slug}><Link to={href(`/blog/${r.slug}`)} className="font-medium hover:underline">{r.title}</Link></li>
          ))}
          {TOOL_LINKS.map((t) => (
            <li key={t.path}><Link to={href(t.path)} className="font-medium hover:underline">{t.label}</Link><span className="block text-[13px] mk-muted">{t.blurb}</span></li>
          ))}
          <li><Link to={href("/reports/tiktok-shop-profit-benchmarks")} className="font-medium hover:underline">TikTok Shop profit benchmark report</Link></li>
        </ul>
      </section>
    </ToolLayout>
  );
}
