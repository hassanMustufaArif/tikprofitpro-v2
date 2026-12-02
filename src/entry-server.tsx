// Build-time prerender entry (vite build --ssr). Renders one URL to HTML with the same tree the
// client hydrates, waiting for every lazy route chunk, and returns the head tags Helmet collected.
import * as ReactDOMServer from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { HelmetProvider, type HelmetServerState } from "react-helmet-async";
import App from "./App";
import { PrerenderDataProvider, type PrerenderData } from "@/lib/prerenderData";
import { STATIC_ROUTES } from "@/seo/routes";

export { STATIC_ROUTES };
export { prerenderPaths, sitemapEntries, APP_SHELL_PATHS } from "@/seo/prerenderManifest";

type Rendered = { html: string; head: string; htmlAttributes: string };

async function toHtml(element: JSX.Element): Promise<string> {
  const server = ReactDOMServer as unknown as {
    renderToReadableStream?: (el: JSX.Element, opts?: object) => Promise<ReadableStream & { allReady: Promise<void> }>;
    renderToPipeableStream?: (el: JSX.Element, opts: object) => { pipe: (w: NodeJS.WritableStream) => void };
  };
  if (server.renderToPipeableStream) {
    const { Writable } = await import("node:stream");
    return new Promise((resolve, reject) => {
      let out = "";
      const sink = new Writable({
        write(chunk, _enc, cb) { out += chunk.toString(); cb(); },
        final(cb) { resolve(out); cb(); },
      });
      const stream = server.renderToPipeableStream!(element, {
        onAllReady() { stream.pipe(sink); },
        onShellError: reject,
        onError(err: unknown) { reject(err); },
      });
    });
  }
  const stream = await server.renderToReadableStream!(element);
  await stream.allReady;
  return new Response(stream).text();
}

export async function render(url: string, data: PrerenderData = {}): Promise<Rendered> {
  const helmetContext: { helmet?: HelmetServerState | null } = {};
  const html = await toHtml(
      <HelmetProvider context={helmetContext}>
        <PrerenderDataProvider value={data}>
          <StaticRouter location={url}>
            <App />
          </StaticRouter>
        </PrerenderDataProvider>
      </HelmetProvider>,
  );
  const h = helmetContext.helmet;
  const head = h
    ? [h.title.toString(), h.priority.toString(), h.meta.toString(), h.link.toString(), h.script.toString()]
        .filter(Boolean)
        .join("\n    ")
    : "";
  return { html, head, htmlAttributes: h ? h.htmlAttributes.toString() : "" };
}
