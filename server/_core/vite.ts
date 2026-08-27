import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import superjson from "superjson";
import type { HeadMeta } from "../../client/src/ssr/prefetch";
import { SITE_DESCRIPTION, SITE_NAME } from "../../shared/siteMeta";

const canonicalOrigin = (process.env.CANONICAL_ORIGIN ?? "").replace(/\/+$/, "");
const configuredSiteName = process.env.SITE_NAME ?? SITE_NAME;

function escapeHtml(value: string) {
  return value.replace(/&/g, String.fromCharCode(38)).replace(/</g, String.fromCharCode(60)).replace(/>/g, String.fromCharCode(62)).replace(/"/g, String.fromCharCode(34)).replace(/'/g, String.fromCharCode(39));
}

function clamp(value: string, limit: number) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length <= limit ? normalized : `${normalized.slice(0, limit - 1).trimEnd()}…`;
}

export function buildHeadTags(head: HeadMeta) {
  const title = escapeHtml(clamp(head.title || configuredSiteName, 70));
  const description = escapeHtml(clamp((head.description || SITE_DESCRIPTION).replace(/[#*_`~]+/g, ""), 200));
  const canonical = head.canonicalPath && canonicalOrigin ? `${canonicalOrigin}${head.canonicalPath}` : undefined;
  const image = head.ogImage?.startsWith("/") ? (canonicalOrigin ? `${canonicalOrigin}${head.ogImage}` : undefined) : head.ogImage;
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:type" content="${head.ogType ?? "website"}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:locale" content="${escapeHtml(head.locale ?? "fr_FR")}" />`,
    `<meta property="og:site_name" content="${escapeHtml(configuredSiteName)}" />`,
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
  ];
  if (canonical) tags.push(`<meta property="og:url" content="${escapeHtml(canonical)}" />`, `<link rel="canonical" href="${escapeHtml(canonical)}" />`);
  if (image) tags.push(`<meta property="og:image" content="${escapeHtml(image)}" />`, `<meta name="twitter:image" content="${escapeHtml(image)}" />`, `<meta property="og:image:alt" content="${escapeHtml(head.ogImageAlt ?? title)}" />`);
  if (head.ogType === "article" && head.publishedTime) tags.push(`<meta property="article:published_time" content="${escapeHtml(head.publishedTime)}" />`);
  if (head.ogType === "article" && head.modifiedTime) tags.push(`<meta property="article:modified_time" content="${escapeHtml(head.modifiedTime)}" />`);
  if (head.notFound || head.noindex) tags.push(`<meta name="robots" content="noindex, follow" />`);
  return tags.join("\n");
}

export function composeHtml(template: string, appHtml: string, head: HeadMeta, dehydratedState: unknown) {
  const serialized = JSON.stringify(superjson.serialize(dehydratedState)).replace(/</g, "\u003c");
  return template
    .replace("</body>", () => `<script>window.__RQ_STATE__ = ${serialized}</script></body>`)
    .replace("<!--app-head-->", () => buildHeadTags(head))
    .replace("<!--app-html-->", () => appHtml);
}

export async function setupVite(app: Express, server: Server) {
  const { createServer: createViteServer } = await import("vite");
  const { default: viteConfig } = await import("../../vite.config");
  const { buildSsrPrefetch } = await import("./ssrCaller");

  const vite = await createViteServer({ ...viteConfig, configFile: false, server: { middlewareMode: true, hmr: { server }, allowedHosts: true }, appType: "custom" });
  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    try {
      const clientTemplate = path.resolve(import.meta.dirname, "../..", "client", "index.html");
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(`src="/src/entry-client.tsx"`, `src="/src/entry-client.tsx?v=${nanoid()}"`);
      template = await vite.transformIndexHtml(req.originalUrl, template);
      template = template.replace("</head>", `<link rel="stylesheet" href="/src/index.css?direct" data-ssr-dev-css></head>`);
      const { render } = await vite.ssrLoadModule("/src/entry-server.tsx");
      const prefetch = await buildSsrPrefetch(req, res);
      const { html, dehydratedState, head } = await render(req.originalUrl, prefetch);
      res.status(head.notFound ? 404 : 200).set("Cache-Control", "no-cache").type("html").end(composeHtml(template, html, head, dehydratedState));
    } catch (error) {
      vite.ssrFixStacktrace(error as Error);
      console.error("[SSR] dev render failed:", error);
      next(error);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath = path.resolve(import.meta.dirname, "..", "..", "public");
  if (!fs.existsSync(distPath)) console.error("Could not find the build directory: make sure to build the client first");
  app.use((req, res, next) => {
    if (req.path === "/index.html") return res.redirect(301, "/");
    if (req.path !== "/" && /\/+$/ .test(req.path)) return res.redirect(301, req.path.replace(/\/+$/, "") + req.originalUrl.slice(req.path.length));
    next();
  });
  app.use(express.static(distPath, { index: false, redirect: false }));
  app.use("*", async (req, res) => {
    const templatePath = path.resolve(distPath, "index.html");
    const template = await fs.promises.readFile(templatePath, "utf-8");
    const fallback: HeadMeta = { title: configuredSiteName, description: SITE_DESCRIPTION };
    res.status(200).set("Cache-Control", "no-cache").type("html").end(composeHtml(template, "", fallback, {}));
  });
}
