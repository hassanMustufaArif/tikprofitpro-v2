import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import { PrerenderDataProvider, readPrerenderData } from "@/lib/prerenderData";
import "./index.css";

const container = document.getElementById("root")!;
const data = readPrerenderData();

const tree = (
  <HelmetProvider>
    <PrerenderDataProvider value={data}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </PrerenderDataProvider>
  </HelmetProvider>
);

// Prerendered pages carry the path they were rendered for. Hydrate only when it matches this URL;
// anything else (the SPA fallback serving "/" for /dashboard, a post published after the build)
// renders fresh so React never tries to adopt markup for a different page.
const norm = (p: string) => p.replace(/\/+$/, "") || "/";
const renderedFor = container.getAttribute("data-prerendered");
if (container.hasChildNodes() && renderedFor !== null && norm(renderedFor) === norm(window.location.pathname)) {
  hydrateRoot(container, tree);
} else {
  container.textContent = "";
  createRoot(container).render(tree);
}
