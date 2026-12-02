import { createContext, useContext, type ReactNode } from "react";

/**
 * Data fetched at build time and baked into a prerendered page (blog posts today). The prerender
 * writes it into <script id="__TPP_DATA__" type="application/json">, and the client reads the same
 * JSON before hydrating, so both renders start from identical data.
 */
export type PrerenderData = Record<string, unknown>;

const Ctx = createContext<PrerenderData>({});

export const PrerenderDataProvider = ({ value, children }: { value: PrerenderData; children: ReactNode }) => (
  <Ctx.Provider value={value}>{children}</Ctx.Provider>
);

export const usePrerenderData = <T,>(key: string): T | undefined => useContext(Ctx)[key] as T | undefined;

export const PRERENDER_DATA_ID = "__TPP_DATA__";

export function readPrerenderData(): PrerenderData {
  if (typeof document === "undefined") return {};
  const el = document.getElementById(PRERENDER_DATA_ID);
  if (!el?.textContent) return {};
  try {
    return JSON.parse(el.textContent) as PrerenderData;
  } catch {
    return {};
  }
}
