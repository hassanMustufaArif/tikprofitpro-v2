import { describe, expect, it } from "vitest";
import { renderMarkdown, safeLink } from "@/lib/markdown";
import { normalizeFaqs } from "@/lib/blog";

describe("renderMarkdown", () => {
  it("renders headings with ids, paragraphs, lists and tables", () => {
    const md = "Short answer first.\n\n## What is the fee?\n\nSix **percent**.\n\n### Detail\n\n- one\n- two\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n";
    const { blocks, headings } = renderMarkdown(md);
    const html = blocks.join("");
    expect(headings).toEqual([{ id: "what-is-the-fee", text: "What is the fee?", level: 2 }, { id: "detail", text: "Detail", level: 3 }]);
    expect(html).toContain('<h2 id="what-is-the-fee">');
    expect(html).toContain("<strong>percent</strong>");
    expect(html).toContain("<ul><li>one</li><li>two</li></ul>");
    expect(html).toContain("<table>");
    expect(html).toContain("<td>2</td>");
  });

  it("escapes raw HTML and drops unsafe links", () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n[x](javascript:alert(1)) [y](https://example.com/a)').blocks.join("");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("javascript:");
    expect(html).toContain('<a href="https://example.com/a" target="_blank" rel="noopener">y</a>');
  });

  it("turns main-site links into root-relative trailing-slash links", () => {
    expect(safeLink("https://tikprofitpro.shop/tools/tiktok-shop-profit-calculator")).toEqual({ href: "/tools/tiktok-shop-profit-calculator/", external: false });
    expect(safeLink("/products")).toEqual({ href: "/products/", external: false });
    expect(safeLink("https://tikprofitpro.shop/")).toEqual({ href: "/", external: false });
  });

  it("demotes a stray H1 and dedupes heading ids", () => {
    const { blocks, headings } = renderMarkdown("# Title\n\n## Same\n\n## Same\n");
    expect(blocks[0]).toMatch(/^<h2/);
    expect(headings.map((h) => h.id)).toEqual(["title", "same", "same-2"]);
  });
});

describe("normalizeFaqs", () => {
  it("accepts q/a and question/answer keys and drops empty rows", () => {
    expect(normalizeFaqs([{ q: "A?", a: "B" }, { question: "C?", answer: "D" }, { q: "", a: "" }, null])).toEqual([
      { q: "A?", a: "B" }, { q: "C?", a: "D" },
    ]);
    expect(normalizeFaqs("nope")).toEqual([]);
  });
});
