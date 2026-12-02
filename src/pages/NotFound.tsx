import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { href } from "@/seo/site";

/** Rendered for unknown paths. The build also writes it to dist/404.html so the host answers 404. */
const NotFound = () => (
  <div data-page="not-found" className="mk-page flex min-h-screen items-center justify-center px-5">
    <Helmet>
      <title>Page Not Found | TikProfitPro</title>
      <meta name="robots" content="noindex, follow" />
    </Helmet>
    <div className="max-w-md text-center">
      <h1 className="mb-3 text-4xl font-semibold tracking-tight">Page not found</h1>
      <p className="mb-6 text-[#55595F]">This page doesn't exist or has moved. These might help:</p>
      <ul className="space-y-2 text-[15px]">
        <li><Link className="underline" to="/">TikTok Shop product research (home)</Link></li>
        <li><Link className="underline" to={href("/tools/tiktok-shop-profit-calculator")}>Free TikTok Shop profit calculator</Link></li>
        <li><Link className="underline" to={href("/blog")}>TikTok Shop seller guides</Link></li>
        <li><Link className="underline" to={href("/pricing")}>Pricing</Link></li>
      </ul>
    </div>
  </div>
);

export default NotFound;
