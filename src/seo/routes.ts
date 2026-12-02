// Metadata for every public route with a fixed URL. Titles are 50-60 characters with the primary
// keyword first and "| TikProfitPro" last; descriptions are 145-155 characters. Both are checked
// (length and uniqueness) by src/test/seoMeta.test.ts. Dynamic pages (category calculators, blog
// posts) build their metadata in their own modules and are checked by the same test.
import { breadcrumbLd, faqLd, organizationLd, productAppLd, websiteLd, type JsonLd } from "./schema";
import { HOME_FAQS } from "./homeFaqs";

export type ChangeFreq = "daily" | "weekly" | "monthly" | "yearly";

export type RouteSeo = {
  title: string;
  description: string;
  priority: number;
  changefreq: ChangeFreq;
  /** Keep out of search indexes (and out of the sitemap). */
  noindex?: boolean;
  /** Canonical points at another URL (e.g. the in-app copy of a public tool). Not in the sitemap. */
  canonicalPath?: string;
  jsonLd?: () => JsonLd[];
  /** Prerender this route at build time (default true). */
  prerender?: boolean;
};

const crumbs = (name: string, path: string) => breadcrumbLd([{ name: "Home", path: "/" }, { name, path }]);

export const STATIC_ROUTES: Record<string, RouteSeo> = {
  "/": {
    title: "TikTok Shop Product Research Tool & Supplier Finder",
    description:
      "Find trending TikTok Shop products before they peak, see margin after the 6% fee and match Alibaba suppliers. Free plan; Pro $39/mo. Built for US sellers.",
    priority: 1.0,
    changefreq: "daily",
    jsonLd: () => [organizationLd(), websiteLd(), productAppLd(), faqLd(HOME_FAQS)],
  },
  "/pricing": {
    title: "TikProfitPro Pricing: Free Plan and Pro at $39 a Month",
    description:
      "TikProfitPro plans: start free with the top 10 trending TikTok Shop products, or go Pro at $39/mo for the full list, product search and sourcing credits.",
    priority: 0.9,
    changefreq: "monthly",
    jsonLd: () => [productAppLd(), crumbs("Pricing", "/pricing")],
  },
  "/demo": {
    title: "TikProfitPro Demo: Trending Product to Supplier in 2 Min",
    description:
      "Watch a 2-minute TikProfitPro demo: spot a trending TikTok Shop product, check its margin after fees and find Alibaba suppliers for it before you list it.",
    priority: 0.6,
    changefreq: "monthly",
    jsonLd: () => [crumbs("Demo", "/demo")],
  },
  "/tutorials": {
    title: "TikTok Shop Product Research Tutorials | TikProfitPro",
    description:
      "Short video tutorials: find trending TikTok Shop products, read virality scores, compare supplier costs and check real margin before you list a product.",
    priority: 0.6,
    changefreq: "monthly",
    jsonLd: () => [crumbs("Tutorials", "/tutorials")],
  },
  "/suppliers": {
    title: "TikTok Shop Suppliers: Where to Source Products (2026)",
    description:
      "Where US TikTok Shop sellers source products: Alibaba, AliExpress and other marketplaces compared by category, shipping and minimum order, plus vetting.",
    priority: 0.6,
    changefreq: "monthly",
    jsonLd: () => [crumbs("Where to source", "/suppliers")],
  },
  "/calculator": {
    title: "In-App TikTok Shop Margin Calculator | TikProfitPro",
    description:
      "Work out profit per order inside your TikProfitPro dashboard: selling price, product cost, shipping, TikTok referral fee, creator commission and ad spend.",
    priority: 0.5,
    changefreq: "monthly",
    canonicalPath: "/tools/tiktok-shop-profit-calculator",
  },
  "/signup": {
    title: "Sign Up Free for TikTok Shop Product Research | TikProfitPro",
    description:
      "Create a free TikProfitPro account with email or Google: see the top 10 trending TikTok Shop products, supplier links and the free profit calculator today.",
    priority: 0.3,
    changefreq: "yearly",
    noindex: true,
  },
  "/login": {
    title: "Log In to Your TikTok Shop Research Account | TikProfitPro",
    description:
      "Log in to TikProfitPro to open your saved TikTok Shop research, trending products, supplier lookups, sourcing credits and your profit calculator results.",
    priority: 0.3,
    changefreq: "yearly",
    noindex: true,
  },
  "/terms": {
    title: "Terms of Service for the TikProfitPro Website | TikProfitPro",
    description:
      "Read the TikProfitPro terms of service: account rules, acceptable use, subscription billing, data accuracy disclaimers and limits of liability for users.",
    priority: 0.2,
    changefreq: "yearly",
    noindex: true,
  },
  "/refund": {
    title: "Refund Policy for Pro Plan Subscriptions | TikProfitPro",
    description:
      "Read the TikProfitPro refund policy for Pro subscriptions: eligibility windows, how to request a refund and how a cancellation affects your next billing.",
    priority: 0.2,
    changefreq: "yearly",
    noindex: true,
  },
};

/** Static routes that belong in the sitemap. */
export const sitemapStaticRoutes = () =>
  Object.entries(STATIC_ROUTES).filter(([, m]) => !m.noindex && !m.canonicalPath);
