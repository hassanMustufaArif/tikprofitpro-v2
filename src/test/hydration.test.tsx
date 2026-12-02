// Hydration check against the real build output: take the HTML that scripts/prerender.mjs wrote to
// dist/<route>/index.html, hydrate it with the client tree and fail on any mismatch React reports.
// (Server and client must not share a process: React's server and client renderers would share
// context state.) Skipped when dist/ has not been built yet; run after `bun run build`.
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import App from "@/App";
import { PrerenderDataProvider, type PrerenderData } from "@/lib/prerenderData";

const DIST = path.resolve(__dirname, "../../dist");
const ROUTES = [
  "/",
  "/pricing",
  "/tools",
  "/tools/tiktok-shop-profit-calculator",
  "/tools/tiktok-shop-profit-calculator/kitchenware",
  "/tools/tiktok-affiliate-commission-calculator",
  "/tools/tiktok-money-calculator",
  "/tools/tiktok-engagement-rate-calculator",
  "/reports/tiktok-shop-profit-benchmarks",
  "/blog",
  "/embed/profit-calculator",
];
// A post prerendered from the API (present when the build could reach it).
const blogDir = path.join(DIST, "blog");
const postSlug = fs.existsSync(blogDir) ? fs.readdirSync(blogDir).find((d) => fs.statSync(path.join(blogDir, d)).isDirectory()) : undefined;
if (postSlug) ROUTES.push(`/blog/${postSlug}`);
const file = (r: string) => path.join(DIST, r === "/" ? "index.html" : `${r.slice(1)}/index.html`);
const built = fs.existsSync(file("/tools/tiktok-shop-profit-calculator"));
const MISMATCH = /hydrat|did not match|server rendered html|Text content does not match|Expected server HTML/i;

// jsdom has no IntersectionObserver (framer-motion's whileInView uses it).
class NoopIO { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
(globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver ??= NoopIO;

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe.skipIf(!built)("prerendered pages hydrate without mismatches (dist/)", () => {
  it.each(ROUTES)("%s", async (route) => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
    const page = fs.readFileSync(file(route), "utf8");
    const m = page.match(/<div id="root" data-prerendered="([^"]*)">([\s\S]*)<\/div>(?:<script id="__TPP_DATA__" type="application\/json">([\s\S]*?)<\/script>)?\s*<\/body>/);
    expect(m, "prerendered root not found").not.toBeNull();
    const data: PrerenderData = m![3] ? JSON.parse(m![3]) : {};
    window.history.pushState({}, "", route === "/" ? "/" : `${route}/`);
    const container = document.createElement("div");
    container.id = "root";
    container.innerHTML = m![2];
    document.body.appendChild(container);
    const h1Before = container.querySelector("h1")?.textContent;

    const errors: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => { errors.push(a.map(String).join(" ")); });
    const recoverable: string[] = [];
    await act(async () => {
      hydrateRoot(
        container,
        <HelmetProvider>
          <PrerenderDataProvider value={data}>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </PrerenderDataProvider>
        </HelmetProvider>,
        { onRecoverableError: (e) => recoverable.push(String((e as Error)?.message ?? e)) },
      );
      for (let i = 0; i < 30; i++) await new Promise((r) => setTimeout(r, 25));
    });
    // Hydration of the lazy route finishes asynchronously: wait until the page's h1 is owned by React.
    await waitFor(() => {
      const h1 = container.querySelector("h1");
      expect(h1 && Object.keys(h1).some((k) => k.startsWith("__reactFiber")), "page never hydrated").toBe(true);
    }, { timeout: 8000 });
    expect(recoverable, recoverable.join("\n")).toEqual([]);
    // React 18 always warns about the `muted` prop on <video> during hydration (facebook/react#10389):
    // a known false positive that changes nothing on screen, so it is ignored here.
    const real = errors.filter((e) => MISMATCH.test(e) && !/did not match.*\bmuted\b/s.test(e));
    expect(real, real.join("\n")).toEqual([]);
    expect(container.querySelector("h1")?.textContent).toBe(h1Before);

    if (route === "/tools/tiktok-shop-profit-calculator") {
      // After hydration the calculator reacts to input (event handlers attached to the server HTML).
      const stat = () => [...container.querySelectorAll("div")].find((d) => d.textContent === "Net profit / unit")?.nextElementSibling?.textContent;
      const input = container.querySelector("#price")!;
      await waitFor(() => expect(Object.keys(input).some((k) => k.startsWith("__reactProps")), "input was not hydrated").toBe(true), { timeout: 8000 });
      const before = stat();
      await act(async () => { fireEvent.change(container.querySelector("#price")!, { target: { value: "50" } }); });
      expect(stat()).not.toBe(before);
      expect(stat()).toBe("$29.50");
    }
  }, 20_000);
});
