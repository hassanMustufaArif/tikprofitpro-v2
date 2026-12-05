#!/usr/bin/env node
// Build-time prerender (runs after `vite build` and `vite build --ssr src/entry-server.tsx`).
// For every public route it renders the React tree to HTML with react-dom/server, injects the
// Helmet head tags (title, description, canonical, OG, JSON-LD) into dist/index.html and writes
// dist/<route>/index.html, so crawlers get full content without running JavaScript.
// It also writes dist/sitemap.xml and, when INDEXNOW_KEY is set, the IndexNow key file.
//
// Blog posts come from the production API (BLOG_API_URL, default https://api.tikprofitpro.shop).
// If the API is down or does not have the blog endpoints yet, the build carries on without posts.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const ssrEntry = path.join(root, "dist-ssr", "entry-server.js");
const SITE = "https://tikprofitpro.shop";
const API = (process.env.BLOG_API_URL || "https://api.tikprofitpro.shop").replace(/\/+$/, "");
const SKIP_API = process.env.PRERENDER_SKIP_API === "1";

const log = (...a) => console.log("[prerender]", ...a);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function getJson(url, ms = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function loadPosts() {
  if (SKIP_API) {
    log("PRERENDER_SKIP_API=1: building without blog posts");
    return { list: [], full: new Map() };
  }
  try {
    const body = await getJson(`${API}/blog/posts?limit=500`);
    const list = (Array.isArray(body?.posts) ? body.posts : []).filter((p) => p && SLUG.test(String(p.slug || "")));
    const full = new Map();
    for (const p of list) {
      try {
        const one = await getJson(`${API}/blog/posts/${encodeURIComponent(p.slug)}`);
        if (one?.post?.content_markdown) full.set(p.slug, one.post);
      } catch (e) {
        log(`post ${p.slug}: ${e.message} (skipped)`);
      }
    }
    const ok = list.filter((p) => full.has(p.slug));
    log(`blog: ${ok.length} published post(s) from ${API}`);
    return { list: ok, full };
  } catch (e) {
    log(`blog API unavailable (${e.message}); building without blog posts`);
    return { list: [], full: new Map() };
  }
}

function inject(template, { head, html, data, url, htmlAttributes }) {
  let out = template.replace(/<title>[\s\S]*?<\/title>\s*/, "");
  out = out.replace("<!--app-head-->", head);
  const dataTag = data && Object.keys(data).length
    ? `<script id="__TPP_DATA__" type="application/json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`
    : "";
  out = out.replace(
    /<div id="root">\s*<!--app-html-->\s*<\/div>/,
    `<div id="root" data-prerendered="${esc(url)}">${html}</div>${dataTag}`,
  );
  if (htmlAttributes) out = out.replace("<html lang=\"en\">", `<html lang="en" ${htmlAttributes}>`);
  return out;
}

function outFile(route) {
  if (route === "/") return path.join(dist, "index.html");
  return path.join(dist, route.replace(/^\/+|\/+$/g, ""), "index.html");
}

function sitemapXml(entries, today) {
  const urls = entries.map((e) => {
    const loc = e.path === "/" ? `${SITE}/` : `${SITE}${e.path.replace(/\/+$/, "")}/`;
    return `  <url><loc>${esc(loc)}</loc><lastmod>${e.lastmod || today}</lastmod><changefreq>${e.changefreq}</changefreq><priority>${e.priority.toFixed(1)}</priority></url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

async function main() {
  const templatePath = path.join(dist, "index.html");
  if (!fs.existsSync(templatePath) || !fs.existsSync(ssrEntry)) {
    throw new Error("run `vite build` and `vite build --ssr src/entry-server.tsx --outDir dist-ssr` first");
  }
  const template = fs.readFileSync(templatePath, "utf8");
  if (!template.includes("<!--app-html-->") || !template.includes("<!--app-head-->")) {
    throw new Error("dist/index.html has no <!--app-head--> / <!--app-html--> markers");
  }
  const ssr = await import(pathToFileURL(ssrEntry).href);
  const { list, full } = await loadPosts();
  const postRefs = list.map((p) => ({ slug: p.slug, updated_at: p.updated_at, published_at: p.published_at }));
  const routes = ssr.prerenderPaths(postRefs);

  // Root last: every other page is built from the untouched template.
  const ordered = [...routes.filter((r) => r !== "/"), ...routes.filter((r) => r === "/")];
  let count = 0;
  for (const route of ordered) {
    let data = {};
    if (route === "/blog") data = { blogPosts: list };
    const m = route.match(/^\/blog\/([^/]+)$/);
    if (m) {
      const post = full.get(m[1]);
      data = { blogPost: post, blogPosts: list.filter((p) => p.slug !== m[1]).slice(0, 6) };
    }
    const rendered = await ssr.render(route, data);
    if (!rendered.head.includes("<title")) throw new Error(`${route}: no <title> in rendered head`);
    if (rendered.html.includes('data-page="not-found"')) throw new Error(`${route}: rendered the 404 page; it must not be served as a 200`);
    const file = outFile(route);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, inject(template, { ...rendered, data, url: route }));
    count++;
  }
  // 404.html: with it present, Cloudflare Pages answers 404 (not the SPA home page) for unknown paths.
  // The page holds the NotFound markup but no data-prerendered attribute, so the client renders
  // fresh: a blog post published after this build still loads (as a 404 until the next deploy).
  const nf = await ssr.render("/__not-found__", {});
  fs.writeFileSync(
    path.join(dist, "404.html"),
    template.replace(/<title>[\s\S]*?<\/title>\s*/, "").replace("<!--app-head-->", nf.head)
      .replace(/<div id="root">\s*<!--app-html-->\s*<\/div>/, `<div id="root">${nf.html}</div>`),
  );

  // Client-only screens: an empty noindex shell so the host serves them with 200.
  const shellHead = '<title>TikProfitPro</title>\n    <meta name="robots" content="noindex, nofollow" />';
  const shell = template.replace(/<title>[\s\S]*?<\/title>\s*/, "").replace("<!--app-head-->", shellHead)
    .replace(/<div id="root">\s*<!--app-html-->\s*<\/div>/, '<div id="root"></div>');
  for (const route of ssr.APP_SHELL_PATHS) {
    const file = outFile(route);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, shell);
  }
  log(`404.html and ${ssr.APP_SHELL_PATHS.length} app shell(s) written`);

  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(dist, "sitemap.xml"), sitemapXml(ssr.sitemapEntries(postRefs), today));

  const key = (process.env.INDEXNOW_KEY || "").trim();
  if (key && /^[A-Za-z0-9-]{8,128}$/.test(key)) {
    fs.writeFileSync(path.join(dist, `${key}.txt`), key);
    log("IndexNow key file written");
  }
  log(`${count} page(s) prerendered, sitemap.xml written`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("[prerender] failed:", e);
    process.exit(1);
  },
);
