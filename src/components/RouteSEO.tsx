import { useLocation } from "react-router-dom";
import SEOHead from "@/components/SEOHead";
import { STATIC_ROUTES } from "@/seo/routes";
import { routeKey } from "@/seo/site";

/** Head tags for routes in the static table. Pages with dynamic metadata render SEOHead themselves. */
export default function RouteSEO() {
  const { pathname } = useLocation();
  const key = routeKey(pathname);
  const meta = STATIC_ROUTES[key];
  if (!meta || meta.selfHead) return null;
  return (
    <SEOHead
      title={meta.title}
      description={meta.description}
      path={key}
      canonicalPath={meta.canonicalPath}
      noindex={meta.noindex}
      jsonLd={meta.jsonLd ? meta.jsonLd() : []}
    />
  );
}
