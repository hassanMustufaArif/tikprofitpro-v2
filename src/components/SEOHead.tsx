import { Helmet } from "react-helmet-async";
import { OG_IMAGE, SITE, SITE_NAME, canonicalUrl } from "@/seo/site";
import { serializeLd, type JsonLd } from "@/seo/schema";

export type SEOHeadProps = {
  title: string;
  description: string;
  /** Path of this page; the canonical and og:url are built from it. */
  path: string;
  /** Point the canonical at another page (duplicate views of the same tool). */
  canonicalPath?: string;
  type?: "website" | "article";
  image?: string | null;
  noindex?: boolean;
  jsonLd?: JsonLd[];
  publishedTime?: string | null;
  modifiedTime?: string | null;
};

/**
 * Title, description, canonical, Open Graph / Twitter tags and JSON-LD for one page.
 * Render exactly one per page: the global RouteSEO renders it for routes in the static table,
 * and dynamic pages (category calculators, blog posts) render their own.
 */
export default function SEOHead({
  title, description, path, canonicalPath, type = "website", image, noindex, jsonLd = [],
  publishedTime, modifiedTime,
}: SEOHeadProps) {
  const url = canonicalUrl(canonicalPath ?? path);
  const img = image ? (image.startsWith("/") && !image.startsWith("//") ? `${SITE}${image}` : image) : OG_IMAGE;
  return (
    <Helmet prioritizeSeoTags>
      <title>{title}</title>
      <meta name="description" content={description} />
      {noindex ? <meta name="robots" content="noindex, follow" /> : <meta name="robots" content="index, follow, max-image-preview:large" />}
      <link rel="canonical" href={url} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:type" content={type} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={img} />
      {img === OG_IMAGE && <meta property="og:image:width" content="1200" />}
      {img === OG_IMAGE && <meta property="og:image:height" content="630" />}
      {publishedTime && <meta property="article:published_time" content={publishedTime} />}
      {(modifiedTime || publishedTime) && <meta property="article:modified_time" content={(modifiedTime || publishedTime)!} />}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={img} />
      {jsonLd.map((ld, i) => (
        <script key={i} type="application/ld+json">{serializeLd(ld)}</script>
      ))}
    </Helmet>
  );
}
