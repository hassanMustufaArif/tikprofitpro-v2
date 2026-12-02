// Every page's title/description in one list, for tests and the build report.
import { STATIC_ROUTES } from "./routes";
import { CATEGORIES, categoryDescription, categoryPath, categoryTitle } from "@/data/categories";

export type PageMeta = { path: string; title: string; description: string; noindex?: boolean };

export function allPageMeta(): PageMeta[] {
  return [
    ...Object.entries(STATIC_ROUTES).map(([path, m]) => ({ path, title: m.title, description: m.description, noindex: m.noindex })),
    ...CATEGORIES.map((c) => ({ path: categoryPath(c.slug), title: categoryTitle(c), description: categoryDescription(c) })),
  ];
}
