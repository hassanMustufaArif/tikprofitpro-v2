import SEOHead from "@/components/SEOHead";
import { STATIC_ROUTES } from "@/seo/routes";
import { breadcrumbLd, calculatorAppLd, faqLd, type Crumb, type Faq } from "@/seo/schema";

/** Head for a calculator page: metadata from the route table plus app, FAQPage and breadcrumb JSON-LD. */
export default function ToolHead({ path, name, description, faqs, crumbs }: { path: string; name: string; description: string; faqs: Faq[]; crumbs: Crumb[] }) {
  const meta = STATIC_ROUTES[path];
  return (
    <SEOHead title={meta.title} description={meta.description} path={path}
      jsonLd={[calculatorAppLd(name, description, path), faqLd(faqs), breadcrumbLd(crumbs)]} />
  );
}
