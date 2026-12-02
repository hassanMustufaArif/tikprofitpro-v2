export const SITE = "https://tikprofitpro.shop";
export const SITE_NAME = "TikProfitPro";
export const OG_IMAGE = `${SITE}/og-image.png`;
export const ORG_ID = `${SITE}/#org`;

/**
 * Canonical URL for a path. Cloudflare Pages serves prerendered `dir/index.html` files at `/dir/`
 * and 308-redirects `/dir` to `/dir/`, so every non-root canonical ends with a slash.
 */
export function canonicalUrl(path: string): string {
  const clean = (path.split(/[?#]/)[0] || "/").replace(/\/+$/, "");
  return clean === "" ? `${SITE}/` : `${SITE}${clean}/`;
}

/** Internal href with the trailing slash the host serves, so crawlers don't take a 308 hop. */
export function href(path: string): string {
  if (path === "/" || /[?#]/.test(path) || /\.[a-z0-9]+$/i.test(path)) return path;
  return path.endsWith("/") ? path : `${path}/`;
}

/** Route-table key for a pathname: no trailing slash except the root. */
export function routeKey(pathname: string): string {
  const p = (pathname.split(/[?#]/)[0] || "/").replace(/\/+$/, "");
  return p === "" ? "/" : p;
}
