// Small, safe Markdown renderer for blog posts (no dependency). All text is HTML-escaped first;
// only the constructs below become markup, and links are limited to http(s) and site paths.
// Supported: ## / ### / #### headings (with ids for the table of contents), paragraphs, ordered and
// unordered lists, tables, block quotes, horizontal rules, **bold**, *italic*, `code`, [links](url),
// and images on their own line: ![alt text](https://... or /path) become a lazy-loaded <figure>.

export type Heading = { id: string; text: string; level: 2 | 3 };
export type RenderedMarkdown = { blocks: string[]; headings: Heading[] };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const slugifyHeading = (s: string) =>
  s.toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "section";

const SITE_RE = /^https?:\/\/(www\.)?tikprofitpro\.shop/i;

/** Link target, or null when it is not allowed. Main-site links become root-relative with a trailing slash. */
export function safeLink(url: string): { href: string; external: boolean } | null {
  const u = url.trim();
  if (SITE_RE.test(u)) {
    let path = u.replace(SITE_RE, "") || "/";
    const [p, rest = ""] = path.split(/(?=[?#])/);
    path = p === "/" || /\.[a-z0-9]+$/i.test(p) || p.endsWith("/") ? p : `${p}/`;
    return { href: path + rest, external: false };
  }
  if (u.startsWith("/") && !u.startsWith("//")) {
    const [p, rest = ""] = u.split(/(?=[?#])/);
    return { href: (p === "/" || p.endsWith("/") || /\.[a-z0-9]+$/i.test(p) ? p : `${p}/`) + rest, external: false };
  }
  if (/^https:\/\/[^\s"'<>]+$/i.test(u) || /^http:\/\/[^\s"'<>]+$/i.test(u)) return { href: u, external: true };
  if (u.startsWith("#")) return { href: u, external: false };
  return null;
}

/** Image source, or null when it is not allowed (https or a site path only). */
export function safeImage(url?: string | null): string | null {
  const u = (url || "").trim();
  if (!u) return null;
  if (u.startsWith("/") && !u.startsWith("//") && !/[\s"'<>]/.test(u)) return u;
  if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return u;
  return null;
}

const IMG_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/;

export function inline(src: string): string {
  // Escape first, then add markup; link URLs are taken from the escaped text and re-validated.
  let s = esc(src);
  const codes: string[] = [];
  s = s.replace(/`([^`]+)`/g, (_m, c) => `\u0000${codes.push(`<code>${c}</code>`) - 1}\u0000`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, text, url) => {
    const l = safeLink(url.replace(/&amp;/g, "&"));
    if (!l) return text;
    const attrs = l.external ? ' target="_blank" rel="noopener"' : "";
    return `<a href="${esc(l.href)}"${attrs}>${text}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  return s.replace(/\u0000(\d+)\u0000/g, (_m, i) => codes[+i]);
}

const isTableSep = (l: string) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l.trim());
const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function renderMarkdown(md: string): RenderedMarkdown {
  const lines = (md || "").replace(/\r\n?/g, "\n").split("\n");
  const blocks: string[] = [];
  const headings: Heading[] = [];
  const used = new Map<string, number>();
  let i = 0;
  const uniqueId = (text: string) => {
    const base = slugifyHeading(text);
    const n = used.get(base) ?? 0;
    used.set(base, n + 1);
    return n ? `${base}-${n + 1}` : base;
  };
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      // A stray H1 is demoted: the page already has one.
      const level = Math.min(4, Math.max(2, h[1].length));
      const text = h[2].replace(/\s+#+\s*$/, "").trim();
      const id = uniqueId(text);
      if (level === 2 || level === 3) headings.push({ id, text: text.replace(/\*\*|`/g, ""), level });
      blocks.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line.trim())) { blocks.push("<hr />"); i++; continue; }
    const im = IMG_LINE.exec(line.trim());
    if (im) {
      const src = safeImage(im[2].replace(/&amp;/g, "&"));
      if (src) {
        const alt = esc(im[1].trim());
        blocks.push(`<figure><img src="${esc(src)}" alt="${alt}" loading="lazy" decoding="async" />${alt ? `<figcaption>${alt}</figcaption>` : ""}</figure>`);
      }
      i++;
      continue;
    }
    if (line.trim().startsWith("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      blocks.push(
        `<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th scope="col">${inline(c)}</th>`).join("")}</tr></thead><tbody>` +
          rows.map((r) => `<tr>${head.map((_, j) => `<td>${inline(r[j] ?? "")}</td>`).join("")}</tr>`).join("") +
          "</tbody></table></div>",
      );
      continue;
    }
    if (/^\s*([-*+])\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/).test(lines[i])) {
        items.push(lines[i].replace(ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/, ""));
        i++;
      }
      const tag = ordered ? "ol" : "ul";
      blocks.push(`<${tag}>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</${tag}>`);
      continue;
    }
    if (line.trim().startsWith(">")) {
      const q: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) q.push(lines[i++].trim().replace(/^>\s?/, ""));
      blocks.push(`<blockquote><p>${inline(q.join(" "))}</p></blockquote>`);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*[-*+]\s|\s*\d+[.)]\s|>|\|)/.test(lines[i]) && !/^(-{3,}|\*{3,})\s*$/.test(lines[i].trim()) && !IMG_LINE.test(lines[i].trim())) {
      para.push(lines[i++].trim());
    }
    if (para.length) blocks.push(`<p>${inline(para.join(" "))}</p>`);
    else i++;
  }
  return { blocks, headings };
}
