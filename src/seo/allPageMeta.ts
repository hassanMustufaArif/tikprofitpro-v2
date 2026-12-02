// Every page's title/description in one list, for tests and the build report.
import { STATIC_ROUTES } from "./routes";

export type PageMeta = { path: string; title: string; description: string; noindex?: boolean };

export function allPageMeta(): PageMeta[] {
  return [
    ...Object.entries(STATIC_ROUTES).map(([path, m]) => ({ path, title: m.title, description: m.description, noindex: m.noindex })),
  ];
}
