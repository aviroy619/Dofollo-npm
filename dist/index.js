"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  DofolloClient: () => DofolloClient,
  DofolloFixes: () => DofolloFixes,
  DofolloHead: () => DofolloHead,
  DofolloSchema: () => DofolloSchema,
  PagesSeoHead: () => PagesSeoHead,
  applyContentFixes: () => applyContentFixes,
  createDofolloRedirectMiddleware: () => createDofolloRedirectMiddleware,
  createEmptyFixes: () => createEmptyFixes,
  createRankMeRabbit: () => createRankMeRabbit,
  createRedirectMiddleware: () => createRedirectMiddleware,
  createRevalidateRoute: () => createRevalidateRoute,
  getDofolloHeadData: () => getDofolloHeadData,
  getDofolloMetadata: () => getDofolloMetadata,
  getLinkSuggestions: () => getLinkSuggestions,
  mergeMetadata: () => mergeMetadata,
  normalizeFixesShape: () => normalizeFixesShape,
  normalizeUrl: () => normalizeUrl2,
  resolveDofolloRedirect: () => resolveDofolloRedirect,
  verifyWebhookSignature: () => verifyWebhookSignature
});
module.exports = __toCommonJS(index_exports);

// src/types.ts
function createEmptyFixes() {
  return {
    external_links: [],
    schema: [],
    titles: [],
    h1: [],
    links: [],
    alt_text: [],
    broken_links: []
  };
}
function normalizeFixesShape(fixes) {
  if (Array.isArray(fixes)) {
    return {
      external_links: fixes.filter((f) => f.type === "external_link"),
      meta_description: fixes.filter((f) => f.type === "meta_description"),
      canonical: fixes.filter((f) => f.type === "canonical"),
      og: fixes.filter((f) => f.type === "og"),
      schema: fixes.filter((f) => f.type === "schema"),
      titles: fixes.filter((f) => f.type === "title"),
      h1: fixes.filter((f) => f.type === "h1"),
      links: fixes.filter((f) => f.type === "link" || f.type === "internal_link"),
      alt_text: fixes.filter((f) => f.type === "alt_text"),
      broken_links: fixes.filter((f) => f.type === "broken_link")
    };
  }
  return {
    external_links: Array.isArray(fixes?.external_links) ? fixes.external_links : [],
    meta_description: fixes?.meta_description ?? [],
    canonical: fixes?.canonical ?? [],
    og: fixes?.og ?? [],
    schema: Array.isArray(fixes?.schema) ? fixes.schema : [],
    titles: Array.isArray(fixes?.titles) ? fixes.titles : [],
    h1: Array.isArray(fixes?.h1) ? fixes.h1 : [],
    links: Array.isArray(fixes?.links) ? fixes.links : [],
    alt_text: Array.isArray(fixes?.alt_text) ? fixes.alt_text : [],
    broken_links: Array.isArray(fixes?.broken_links) ? fixes.broken_links : []
  };
}

// src/normalise.ts
function normalizeUrl(value, baseUrl) {
  if (!value?.trim()) return "";
  try {
    const relative = !/^(https?:)?\/\//i.test(value);
    const base = baseUrl && /^https?:\/\//i.test(baseUrl) ? baseUrl : void 0;
    const u = new URL(value.trim(), base ?? "https://rmr.invalid");
    if (!/^https?:$/.test(u.protocol)) return "";
    u.protocol = "https:";
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    u.hash = "";
    u.pathname = u.pathname.replace(/\/+$/, "") || "/";
    for (const key of [...u.searchParams.keys()]) if (/^(utm_.*|gclid|fbclid)$/i.test(key)) u.searchParams.delete(key);
    u.searchParams.sort();
    return relative && !base ? u.pathname + u.search : u.toString();
  } catch {
    return "";
  }
}
function urlsMatch(a, b, baseUrl) {
  const base = baseUrl && /^https?:\/\//i.test(baseUrl) ? baseUrl : void 0;
  const absolute = (v) => /^(https?:)?\/\//i.test(v);
  const left = normalizeUrl(a, base), right = normalizeUrl(b, base);
  if (!left || !right) return false;
  if (!base && (!absolute(a) || !absolute(b))) {
    const path = (v) => {
      const u = new URL(v, "https://rmr.invalid");
      return u.pathname + u.search;
    };
    return path(left) === path(right);
  }
  return left === right;
}
function imageMatchScore(src, target, baseUrl) {
  const unwrap = (value) => {
    try {
      const u = new URL(value, "https://rmr.invalid");
      return u.pathname === "/_next/image" ? u.searchParams.get("url") || value : value;
    } catch {
      return value;
    }
  };
  const a = unwrap(src), b = unwrap(target);
  if (urlsMatch(a, b, baseUrl)) return 2;
  try {
    const filename = (s) => decodeURIComponent(new URL(s, "https://rmr.invalid").pathname.split("/").pop() || "");
    return !!filename(a) && filename(a) === filename(b) ? 1 : 0;
  } catch {
    return 0;
  }
}
function findImageFix(src, fixes, baseUrl) {
  return fixes.find((f) => imageMatchScore(src, f.image_url, baseUrl) === 2) ?? fixes.find((f) => imageMatchScore(src, f.image_url, baseUrl) === 1);
}
function safeHref(value) {
  return !!value && !/^[\s\u0000-\u001f]*(?:javascript|data|vbscript):/i.test(value) && /^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(value);
}

// src/client.ts
var processState = globalThis;
var shared = processState.__rankMeRabbitNextV2 ??= { queues: /* @__PURE__ */ new Map(), heartbeats: /* @__PURE__ */ new Set() };
var { queues, heartbeats } = shared;
var DofolloClient = class {
  constructor(options) {
    this.latest = null;
    this.siteId = options.siteId || process.env.RMR_SITE_ID || process.env.DOFOLLO_SITE_ID || "";
    this.apiKey = options.apiKey || process.env.RMR_API_KEY || process.env.DOFOLLO_API_KEY || "";
    this.apiUrl = (options.apiUrl ?? "https://api.rankmerabbit.com").replace(/\/$/, "");
    this.revalidate = options.revalidate ?? options.cacheTtl ?? 3600;
    this.fetcher = options.fetcher ?? fetch;
    this.debug = options.debug ?? false;
    this.onUnauthorized = options.onUnauthorized;
  }
  endpoint(suffix) {
    return `${this.apiUrl}/api/public/v1/sites/${encodeURIComponent(this.siteId)}${suffix}`;
  }
  log(reason, error) {
    if (this.debug) console.debug("[RMR]", reason, error ?? "");
  }
  async heartbeat() {
    const key = this.endpoint("") + this.apiKey;
    if (heartbeats.has(key)) return;
    heartbeats.add(key);
    try {
      await this.fetcher(this.endpoint("/connector/heartbeat"), { method: "POST", headers: { "X-RankMeRabbit-API-Key": this.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ package: "@rankmerabbit/next", version: "2.0.0", framework: "nextjs" }), cache: "no-store" });
    } catch (error) {
      this.log("heartbeat failed", error);
    }
  }
  async getFixes() {
    if (!this.siteId || !this.apiKey) {
      this.log("missing site ID or API key");
      return null;
    }
    void this.heartbeat();
    try {
      const response = await this.fetcher(this.endpoint("/fixes"), {
        headers: { "X-RankMeRabbit-API-Key": this.apiKey },
        next: { tags: ["rmr-fixes"], revalidate: this.revalidate }
      });
      if (!response.ok) {
        if (response.status === 401) this.onUnauthorized?.();
        this.log(`fix read returned ${response.status}`);
        return null;
      }
      const raw = await response.json();
      const payload = raw.data ?? raw;
      if (!payload.fixes || raw.success === false) {
        this.log("invalid fixes payload");
        return null;
      }
      const fixes = normalizeFixesShape(payload.fixes);
      const types = { titles: "title", h1: "h1", schema: "schema", links: "internal_link", alt_text: "alt_text", broken_links: "broken_link", external_links: "external_link" };
      for (const [bucket, entries] of Object.entries(fixes)) for (const fix of entries ?? []) fix.type ||= types[bucket] ?? bucket;
      this.latest = { siteId: payload.site_id, generatedAt: payload.generated_at, fixes };
      return this.latest;
    } catch (error) {
      this.log("fix read failed", error);
      return null;
    }
  }
  /** Cache-only: middleware never fetches or confirms. */
  getCachedFixes() {
    return this.latest;
  }
  async getFixesForPage(path) {
    if (!path?.trim()) return createEmptyFixes();
    const all = await this.getFixes();
    if (!all) return createEmptyFixes();
    const buckets = Object.entries(all.fixes);
    return Object.fromEntries(buckets.map(([key, fixes]) => [key, (fixes ?? []).filter((f) => {
      const match = urlsMatch(f.page_url, path);
      if (!match && this.debug) console.debug("[RMR] skipped", f.type, f.id, "page URL does not match requested path");
      return match;
    })]));
  }
  async getSchema(path) {
    return (await this.getFixesForPage(path)).schema;
  }
  async getTitle(path) {
    return (await this.getFixesForPage(path)).titles[0] ?? null;
  }
  async getH1(path) {
    return (await this.getFixesForPage(path)).h1[0] ?? null;
  }
  async getLinks(path) {
    return (await this.getFixesForPage(path)).links;
  }
  async getAltText(path) {
    return (await this.getFixesForPage(path)).alt_text;
  }
  async getBrokenLinks(path) {
    return (await this.getFixesForPage(path)).broken_links;
  }
  /** Enqueue only fixes actually emitted by a renderer. Never call from middleware. */
  async confirmApplied(fixes) {
    const key = this.endpoint("/fixes/applied") + this.apiKey;
    let queue = queues.get(key);
    if (!queue) {
      queue = { pending: /* @__PURE__ */ new Map(), seen: /* @__PURE__ */ new Set() };
      queues.set(key, queue);
    }
    const q = queue;
    for (const fix of fixes) {
      if (!fix.id || !fix.type) {
        this.log("confirmation skipped: missing fix identity");
        continue;
      }
      const type = fix.type === "link" ? "internal_link" : fix.type;
      const id = `${type}:${fix.id}`;
      if (!q.seen.has(id)) {
        q.seen.add(id);
        q.pending.set(id, { id: fix.id, type });
      }
    }
    const schedule = () => {
      if (!q.timer) {
        q.timer = setTimeout(() => {
          void q.flush?.();
        }, 1e4);
        q.timer.unref?.();
      }
    };
    q.flush = async () => {
      if (q.timer) clearTimeout(q.timer);
      q.timer = void 0;
      const batch = [...q.pending.entries()].slice(0, 50);
      batch.forEach(([id]) => q.pending.delete(id));
      if (!batch.length) return;
      try {
        const result = await this.fetcher(this.endpoint("/fixes/applied"), { method: "POST", headers: { "X-RankMeRabbit-API-Key": this.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ fixes: batch.map(([, fix]) => fix) }), cache: "no-store" });
        if (!result.ok) {
          batch.forEach(([id]) => q.seen.delete(id));
          if (result.status === 401) this.onUnauthorized?.();
          this.log(`confirmation returned ${result.status}`);
        } else {
          const resultBody = await result.json().catch(() => null);
          for (const failure of resultBody?.failures ?? []) {
            q.seen.delete(`${failure.type}:${failure.id}`);
            this.log(`confirmation rejected: ${failure.reason ?? "unknown reason"}`);
          }
        }
      } catch (error) {
        batch.forEach(([id]) => q.seen.delete(id));
        this.log("confirmation failed", error);
      }
      if (q.pending.size) schedule();
    };
    if (q.pending.size >= 50) void q.flush();
    else if (q.pending.size) schedule();
  }
};

// src/utils.ts
var import_htmlparser2 = require("htmlparser2");
function normalizeUrl2(value, baseUrl) {
  return normalizeUrl(value, baseUrl);
}
var escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var text = (n) => import_htmlparser2.DomUtils.textContent(n);
var normalizedText = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
var isTag = (n) => "name" in n && "attribs" in n;
function walk(n, visit) {
  if (n.type !== "root") visit(n);
  if ("children" in n) [...n.children].forEach((c) => walk(c, visit));
}
function replace(n, nodes) {
  const parent = n.parent;
  if (!parent) return;
  const at = parent.children.indexOf(n);
  parent.children.splice(at, 1, ...nodes);
  parent.children.forEach((c, i, all) => {
    c.parent = parent;
    c.prev = all[i - 1] ?? null;
    c.next = all[i + 1] ?? null;
  });
}
function applyContentFixes(html, fixes, options = {}) {
  if (!html) return html;
  try {
    const doc = (0, import_htmlparser2.parseDocument)(html, { decodeEntities: true });
    const f = normalizeFixesShape(fixes);
    const baseUrl = /^https?:\/\//i.test(options.baseUrl ?? "") ? options.baseUrl : Object.values(f).flatMap((bucket) => bucket ?? []).find((fix) => /^https?:\/\//i.test(fix.page_url))?.page_url;
    const applied = [];
    const done = (fix) => {
      applied.push(fix);
      if (options.debug) console.debug("[RMR] applied", fix.type, fix.id);
    };
    const elements = [];
    walk(doc, (n) => {
      if (isTag(n)) elements.push(n);
    });
    const h1s = elements.filter((n) => isTag(n) && n.name === "h1");
    const usedH1 = /* @__PURE__ */ new Set();
    for (const fix of f.h1) {
      if (!fix.new_h1) continue;
      const n = h1s.find((n2) => !usedH1.has(n2) && normalizedText(text(n2)) === normalizedText(fix.current_h1)) ?? (h1s.length === 1 && !usedH1.has(h1s[0]) ? h1s[0] : void 0);
      if (n && isTag(n) && text(n) !== fix.new_h1) {
        n.children = (0, import_htmlparser2.parseDocument)(escape(fix.new_h1)).children;
        n.children.forEach((c) => {
          c.parent = n;
        });
        usedH1.add(n);
        done(fix);
      }
    }
    for (const n of elements) {
      if (!isTag(n)) continue;
      if (n.name === "img") {
        const fix = findImageFix(n.attribs.src || "", f.alt_text, baseUrl);
        if (fix && n.attribs.alt !== fix.new_alt) {
          n.attribs.alt = fix.new_alt;
          done(fix);
        }
      }
      if (n.name !== "a") continue;
      const href = n.attribs.href || "";
      const removal = f.external_links.find((f2) => /^(remove|remove_link)$/.test(f2.action_type) && urlsMatch(href, f2.link_url, baseUrl));
      if (removal) {
        replace(n, n.children);
        done(removal);
        continue;
      }
      const broken = f.broken_links.find((f2) => urlsMatch(href, f2.broken_url, baseUrl));
      if (broken) {
        const action = broken.action_type;
        if (action === "remove" || action === "remove_link") {
          replace(n, n.children);
          done(broken);
          continue;
        }
        if (safeHref(broken.new_url) && href !== broken.new_url) {
          n.attribs.href = broken.new_url;
          done(broken);
        }
      }
      for (const fix of f.external_links) {
        if (!urlsMatch(href, fix.link_url, baseUrl)) continue;
        if (fix.action_type === "remove" || fix.action_type === "remove_link") {
          replace(n, n.children);
          done(fix);
          break;
        }
        const tokens = new Set((n.attribs.rel || "").split(/\s+/).filter(Boolean));
        const before = [...tokens].join(" ");
        if (/^(nofollow|add_nofollow)$/.test(fix.action_type)) tokens.add("nofollow");
        if (/^(dofollow|remove_nofollow)$/.test(fix.action_type)) tokens.delete("nofollow");
        const after = [...tokens].join(" ");
        if (before !== after) {
          n.attribs.rel = after;
          done(fix);
        }
      }
    }
    const blocked = /* @__PURE__ */ new Set(["a", "h1", "h2", "h3", "h4", "h5", "h6", "code", "pre", "script", "style", "button"]);
    const targets = /* @__PURE__ */ new Set();
    walk(doc, (n) => {
      if (isTag(n) && n.name === "a" && n.attribs.href) targets.add(n.attribs.href);
    });
    for (const fix of f.links) {
      if (!fix.anchor_text || !safeHref(fix.target_url) || [...targets].some((t) => urlsMatch(t, fix.target_url, baseUrl))) continue;
      const candidates = [];
      walk(doc, (n) => {
        if (!isTag(n) || !/^(p|li)$/.test(n.name)) return;
        for (let parent = n.parent; parent; parent = parent.parent) if (isTag(parent) && blocked.has(parent.name)) return;
        let value = "";
        const collect = (node, excluded) => {
          const skip = excluded || isTag(node) && (blocked.has(node.name) || node !== n && /^(p|li)$/.test(node.name));
          if (node.type === "text") value += skip ? "\0".repeat(node.data.length) : node.data;
          else if ("children" in node) node.children.forEach((c) => collect(c, skip));
        };
        collect(n, false);
        const context = normalizedText(fix.context || "");
        for (let at = value.toLowerCase().indexOf(fix.anchor_text.toLowerCase()); at >= 0; at = value.toLowerCase().indexOf(fix.anchor_text.toLowerCase(), at + fix.anchor_text.length)) {
          const window = normalizedText(value.slice(Math.max(0, at - context.length), at + fix.anchor_text.length + context.length));
          const score = context && window.includes(context) ? 1 : 0;
          candidates.push({ container: n, start: at, end: at + fix.anchor_text.length, score });
        }
      });
      const candidate = candidates.find((c) => c.score > 0) ?? candidates[0];
      if (candidate && isTag(candidate.container)) {
        const { container, start, end } = candidate;
        let offset = 0;
        const partition = (node) => {
          const bins2 = [[], [], []];
          if (node.type === "text") {
            const from = offset, to = offset + node.data.length;
            offset = to;
            const bounds = [[from, Math.min(to, start)], [Math.max(from, start), Math.min(to, end)], [Math.max(from, end), to]];
            bounds.forEach(([a, b], i) => {
              if (b > a) bins2[i].push(...(0, import_htmlparser2.parseDocument)(escape(node.data.slice(a - from, b - from))).children);
            });
          } else if (isTag(node)) {
            const children = [[], [], []];
            node.children.forEach((c) => partition(c).forEach((part, i) => children[i].push(...part)));
            if (!node.children.length) bins2[offset < start ? 0 : offset < end ? 1 : 2].push(node);
            children.forEach((part, i) => {
              if (!part.length) return;
              const clone = (0, import_htmlparser2.parseDocument)(import_htmlparser2.DomUtils.getOuterHTML(node)).children[0];
              if (clone && isTag(clone)) {
                clone.children = part;
                part.forEach((c) => {
                  c.parent = clone;
                });
                bins2[i].push(clone);
              }
            });
          } else bins2[offset < start ? 0 : offset < end ? 1 : 2].push(node);
          return bins2;
        };
        const bins = [[], [], []];
        container.children.forEach((c) => partition(c).forEach((part, i) => bins[i].push(...part)));
        const anchor = (0, import_htmlparser2.parseDocument)(`<a href="${escape(fix.target_url)}"></a>`).children[0];
        if (!isTag(anchor)) continue;
        anchor.children = bins[1];
        anchor.children.forEach((c) => {
          c.parent = anchor;
        });
        container.children = [...bins[0], anchor, ...bins[2]];
        container.children.forEach((c, i, all) => {
          c.parent = container;
          c.prev = all[i - 1] ?? null;
          c.next = all[i + 1] ?? null;
        });
        targets.add(fix.target_url);
        done(fix);
      }
    }
    const unique = [...new Map(applied.map((f2) => [f2.type + ":" + f2.id, f2])).values()];
    const output = applied.length ? import_htmlparser2.DomUtils.getOuterHTML(doc) : html;
    if (options.debug) {
      for (const bucket of Object.values(f)) for (const fix of bucket || []) if (!applied.includes(fix)) console.debug("[RMR] skipped", fix.type, fix.id, "no eligible match, unsafe destination, or already present");
    }
    if (unique.length) {
      try {
        options.onApplied?.(unique);
      } catch {
      }
    }
    return output;
  } catch (error) {
    if (options.debug) console.debug("[RMR] HTML unchanged", error);
    return html;
  }
}
function getLinkSuggestions(fixes) {
  return normalizeFixesShape(fixes).links;
}

// src/components/DofolloFixes.tsx
var import_jsx_runtime = require("react/jsx-runtime");
async function DofolloFixes({
  client,
  pageUrl,
  html,
  as = "div",
  className,
  baseUrl
}) {
  const fixes = await client.getFixesForPage(pageUrl);
  const fixedContent = applyContentFixes(html, fixes, {
    baseUrl: baseUrl ?? pageUrl,
    onApplied: (applied) => {
      void client.confirmApplied(applied);
    }
  });
  const Wrapper = as;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wrapper, { className, dangerouslySetInnerHTML: { __html: fixedContent } });
}

// src/rankmerabbit.tsx
var import_react = require("react");
var import_image = __toESM(require("next/image"));
function mergeMetadata(base, values) {
  const defined = (object) => Object.fromEntries(Object.entries(object).filter(([, v]) => v !== void 0 && v !== null));
  const supplied = defined(values);
  const merged = { ...base, ...supplied };
  if (values.alternates) merged.alternates = { ...base.alternates, ...defined(values.alternates) };
  if (values.openGraph) merged.openGraph = { ...base.openGraph, ...defined(values.openGraph) };
  if (values.robots && typeof values.robots === "object" && typeof base.robots === "object") {
    merged.robots = { ...base.robots, ...defined(values.robots) };
    if (values.robots.googleBot && typeof values.robots.googleBot === "object" && base.robots?.googleBot && typeof base.robots.googleBot === "object") merged.robots.googleBot = { ...base.robots.googleBot, ...defined(values.robots.googleBot) };
  }
  return merged;
}
function metadataForFixes(fixes) {
  const metadata = {};
  const applied = [];
  const title = fixes.titles.find((f) => !!f.new_title);
  if (title) {
    metadata.title = title.new_title;
    applied.push(title);
  }
  const description = fixes.meta_description?.find((f) => !!f.new_description);
  if (description) {
    metadata.description = description.new_description;
    applied.push(description);
  }
  const canonical = fixes.canonical?.find((f) => !!f.new_canonical && safeHref(f.new_canonical));
  if (canonical) {
    metadata.alternates = { canonical: canonical.new_canonical };
    applied.push(canonical);
  }
  const hasFields = (value) => typeof value === "string" ? value.length > 0 : !!value && typeof value === "object" && Object.values(value).some((v) => v !== void 0 && v !== null);
  const og = fixes.og?.find((f) => hasFields(f.openGraph) || hasFields(f.robots));
  if (og) {
    if (og.openGraph) metadata.openGraph = og.openGraph;
    if (og.robots) metadata.robots = og.robots;
    applied.push(og);
  }
  return { metadata, applied };
}
function createRankMeRabbit(options = {}) {
  const client = new DofolloClient({ ...options, siteId: options.siteId ?? "", apiKey: options.apiKey ?? "" });
  const confirm = (fixes) => {
    void client.confirmApplied(fixes);
  };
  async function getPageSeo(path) {
    const fixes = await client.getFixesForPage(path);
    return { h1: fixes.h1[0]?.new_h1, h1Fix: fixes.h1[0], metadata: metadataForFixes(fixes).metadata, schemas: fixes.schema, fixes };
  }
  async function withSeo(path, base = {}) {
    try {
      const { fixes } = await getPageSeo(path);
      const { metadata, applied } = metadataForFixes(fixes);
      const result = mergeMetadata(base, metadata);
      if (options.debug) for (const fix of [...fixes.titles, ...fixes.meta_description ?? [], ...fixes.canonical ?? [], ...fixes.og ?? []]) console.debug("[RMR] metadata", fix.type, fix.id, applied.includes(fix) ? "emitted supplied value" : "skipped: no supplied value, unsafe canonical, or newer fix selected");
      confirm(applied);
      return result;
    } catch (error) {
      if (options.debug) console.debug("[RMR] metadata unchanged", error);
      return base;
    }
  }
  async function RmrJsonLd({ path }) {
    if (!path?.trim()) {
      if (options.debug) console.debug("[RMR] schema skipped: path required");
      return null;
    }
    try {
      const { schemas } = await getPageSeo(path);
      const elements = schemas.map((fix, index) => {
        const json = JSON.stringify(fix.schema_markup).replace(/</g, "\\u003c");
        return (0, import_react.createElement)("script", { key: fix.id || index, type: "application/ld+json", dangerouslySetInnerHTML: { __html: json } });
      });
      if (options.debug) console.debug("[RMR] schema emitted", schemas.map((f) => f.id));
      confirm(schemas);
      return (0, import_react.createElement)(import_react.Fragment, null, ...elements);
    } catch (error) {
      if (options.debug) console.debug("[RMR] schema skipped", error);
      return null;
    }
  }
  async function RmrLayoutJsonLd({ resolvePath }) {
    try {
      return await RmrJsonLd({ path: await resolvePath() });
    } catch {
      return null;
    }
  }
  async function applyContentFixes2(path, html) {
    try {
      return applyContentFixes(html, (await getPageSeo(path)).fixes, { baseUrl: path.startsWith("http") ? path : void 0, debug: options.debug, onApplied: confirm });
    } catch {
      return html;
    }
  }
  async function RmrImage({ path, ...props }) {
    try {
      const { fixes } = await getPageSeo(path);
      const source = typeof props.src === "string" ? props.src : "default" in props.src ? props.src.default.src : props.src.src;
      const fix = findImageFix(source, fixes.alt_text);
      if (options.debug) console.debug("[RMR] image", fix?.id, fix ? props.alt === fix.new_alt ? "skipped: alt already present" : "matched alt fix" : "skipped: image URL and filename did not match");
      if (fix && props.alt !== fix.new_alt) {
        confirm([fix]);
        return (0, import_react.createElement)(import_image.default, { ...props, alt: fix.new_alt });
      }
    } catch (error) {
      if (options.debug) console.debug("[RMR] image unchanged", error);
    }
    return (0, import_react.createElement)(import_image.default, props);
  }
  function redirectFor(path) {
    const fix = client.getCachedFixes()?.fixes.broken_links.find((f) => urlsMatch(f.broken_url, path) && safeHref(f.new_url) && !urlsMatch(f.new_url, path));
    return fix?.new_url ?? null;
  }
  async function getServerSideSeo(path, base = {}) {
    const seo = await getPageSeo(path);
    return { ...seo, metadata: await withSeo(path, base) };
  }
  return { getPageSeo, withSeo, RmrJsonLd, RmrLayoutJsonLd, applyContentFixes: applyContentFixes2, RmrImage, redirectFor, confirm, getServerSideSeo };
}

// src/components/DofolloHead.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
async function getDofolloHeadData({
  client,
  pageUrl,
  fallbackTitle = null
}) {
  const titleFix = await client.getTitle(pageUrl);
  return {
    title: titleFix?.new_title ?? fallbackTitle,
    titleFix
  };
}
async function getDofolloMetadata(props) {
  if (props.client.getFixesForPage) {
    const { metadata, applied } = metadataForFixes(await props.client.getFixesForPage(props.pageUrl));
    void props.client.confirmApplied?.(applied);
    return mergeMetadata({ ...props.metadata, title: props.metadata?.title ?? props.fallbackTitle ?? void 0 }, metadata);
  }
  const { title, titleFix } = await getDofolloHeadData(props);
  if (!title) {
    return {};
  }
  if (titleFix) void props.client.confirmApplied?.([titleFix]);
  return { title };
}
async function DofolloHead(props) {
  const { title, titleFix } = await getDofolloHeadData(props);
  if (!title) {
    return null;
  }
  if (titleFix) void props.client.confirmApplied?.([titleFix]);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("title", { children: title });
}

// src/components/DofolloSchema.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
async function DofolloSchema({
  client,
  pageUrl
}) {
  if (!pageUrl) return null;
  try {
    const schemaFixes = await client.getSchema(pageUrl);
    if (!schemaFixes.length) {
      return null;
    }
    const markup = schemaFixes.map((fix) => JSON.stringify(fix.schema_markup).replace(/</g, "\\u003c"));
    void client.confirmApplied?.(schemaFixes);
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_jsx_runtime3.Fragment, { children: schemaFixes.map((fix, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      "script",
      {
        type: "application/ld+json",
        dangerouslySetInnerHTML: {
          __html: markup[index]
        }
      },
      `${fix.page_url}:${fix.published_at}:${index}`
    )) });
  } catch {
    return null;
  }
}

// src/middleware.ts
var import_server = require("next/server");
async function resolveDofolloRedirect(client, requestUrl, options = {}) {
  try {
    const siteFixes = client.getCachedFixes?.();
    const fixes = siteFixes?.fixes ?? [];
    const normalized = normalizeFixesShape(fixes);
    const match = findBrokenLinkMatch(normalized.broken_links, requestUrl);
    if (!match || !safeHref(match.new_url) || urlsMatch(match.new_url, requestUrl)) {
      return null;
    }
    return {
      destination: match.new_url,
      match,
      permanent: options.permanent ?? true
    };
  } catch {
    return null;
  }
}
function createDofolloRedirectMiddleware(client, options = {}) {
  return async (request) => {
    const redirect = await resolveDofolloRedirect(client, request.nextUrl.toString(), options);
    if (!redirect) {
      return import_server.NextResponse.next();
    }
    return import_server.NextResponse.redirect(new URL(redirect.destination, request.url), redirect.permanent ? 308 : 307);
  };
}
function createRedirectMiddleware(redirects, options = {}) {
  return (request) => {
    try {
      const entry = Object.entries(redirects).find(([from]) => urlsMatch(from, request.url));
      if (entry && safeHref(entry[1]) && !urlsMatch(entry[1], request.url)) return import_server.NextResponse.redirect(new URL(entry[1], request.url), options.permanent === false ? 307 : 308);
    } catch {
    }
    return import_server.NextResponse.next();
  };
}
function findBrokenLinkMatch(fixes, requestUrl) {
  const normalizedRequestUrl = normalizeUrl(requestUrl);
  for (const fix of fixes) {
    const normalizedBrokenUrl = normalizeUrl(fix.broken_url);
    if (normalizedBrokenUrl === normalizedRequestUrl || urlsMatch(fix.broken_url, requestUrl)) {
      return fix;
    }
  }
  return null;
}

// src/revalidate.ts
var import_node_crypto = require("crypto");
function verifyWebhookSignature(body, header, secret, now = Date.now()) {
  if (!secret || !header) return false;
  const match = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(header);
  if (!match) return false;
  const timestamp = Number(match[1]);
  if (!Number.isSafeInteger(timestamp) || Math.abs(now / 1e3 - timestamp) > 300) return false;
  const expected = (0, import_node_crypto.createHmac)("sha256", secret).update(`${match[1]}.${body}`).digest();
  const actual = Buffer.from(match[2], "hex");
  return actual.length === expected.length && (0, import_node_crypto.timingSafeEqual)(actual, expected);
}
function createRevalidateRoute({ secret = process.env.RMR_WEBHOOK_SECRET ?? process.env.DOFOLLO_WEBHOOK_SECRET ?? "" } = {}) {
  return async function POST(request) {
    let body;
    try {
      body = await request.text();
    } catch {
      return Response.json({ error: "unreadable body" }, { status: 400 });
    }
    if (!verifyWebhookSignature(body, request.headers.get("X-RMR-Signature"), secret)) return Response.json({ error: "invalid signature" }, { status: 401 });
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return Response.json({ error: "invalid JSON" }, { status: 400 });
    }
    if (!payload || !Array.isArray(payload.paths) || typeof payload.version !== "string" || payload.paths.some((p) => typeof p !== "string" || !p.startsWith("/") || p.startsWith("//") || /[?#\u0000-\u001f]/.test(p))) return Response.json({ error: "invalid paths or version" }, { status: 400 });
    try {
      const { revalidateTag, revalidatePath } = await import("next/cache");
      revalidateTag("rmr-fixes", { expire: 0 });
      for (const path of new Set(payload.paths)) revalidatePath(path);
      return Response.json({ revalidated: true, version: payload.version });
    } catch {
      return Response.json({ error: "revalidation failed" }, { status: 503 });
    }
  };
}

// src/pages.tsx
var import_head = __toESM(require("next/head"));
var import_jsx_runtime4 = require("react/jsx-runtime");
var titleText = (title) => {
  if (typeof title === "string") return title;
  if (title && typeof title === "object") {
    const t = title;
    return t.absolute ?? t.default;
  }
};
function robotsText(value) {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return;
  return Object.entries(value).flatMap(([key, v]) => {
    if (key === "googleBot" || v === void 0 || v === null) return [];
    if (key === "index" || key === "follow") return [v ? key : `no${key}`];
    if (typeof v === "boolean") return v ? [key] : [];
    return [`${key}:${Array.isArray(v) ? v.join(",") : v}`];
  }).join(", ");
}
function PagesSeoHead({ metadata }) {
  const title = titleText(metadata.title);
  const canonical = metadata.alternates?.canonical;
  const canonicalText = canonical && typeof canonical === "object" && "url" in canonical ? String(canonical.url) : canonical ? String(canonical) : void 0;
  const og = metadata.openGraph;
  const robots = robotsText(metadata.robots);
  const googleBot = metadata.robots && typeof metadata.robots === "object" ? robotsText(metadata.robots.googleBot) : void 0;
  const images = og?.images ? Array.isArray(og.images) ? og.images : [og.images] : [];
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_head.default, { children: [
    title && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("title", { children: title }),
    metadata.description && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("meta", { name: "description", content: metadata.description }),
    canonicalText && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("link", { rel: "canonical", href: canonicalText }),
    robots && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("meta", { name: "robots", content: robots }),
    googleBot && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("meta", { name: "googlebot", content: googleBot }),
    titleText(og?.title) && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("meta", { property: "og:title", content: titleText(og?.title) }),
    og?.description && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("meta", { property: "og:description", content: og.description }),
    og?.url && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("meta", { property: "og:url", content: String(og.url) }),
    og?.siteName && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("meta", { property: "og:site_name", content: og.siteName }),
    og?.type && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("meta", { property: "og:type", content: og.type }),
    images.map((image, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("meta", { property: "og:image", content: typeof image === "object" && image && "url" in image ? String(image.url) : String(image) }, `og-image-${index}`))
  ] });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DofolloClient,
  DofolloFixes,
  DofolloHead,
  DofolloSchema,
  PagesSeoHead,
  applyContentFixes,
  createDofolloRedirectMiddleware,
  createEmptyFixes,
  createRankMeRabbit,
  createRedirectMiddleware,
  createRevalidateRoute,
  getDofolloHeadData,
  getDofolloMetadata,
  getLinkSuggestions,
  mergeMetadata,
  normalizeFixesShape,
  normalizeUrl,
  resolveDofolloRedirect,
  verifyWebhookSignature
});
