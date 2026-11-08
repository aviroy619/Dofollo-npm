"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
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
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/middleware.ts
var middleware_exports = {};
__export(middleware_exports, {
  createDofolloRedirectMiddleware: () => createDofolloRedirectMiddleware,
  createRedirectMiddleware: () => createRedirectMiddleware,
  resolveDofolloRedirect: () => resolveDofolloRedirect
});
module.exports = __toCommonJS(middleware_exports);
var import_server = require("next/server");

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
function safeHref(value) {
  return !!value && !/^[\s\u0000-\u001f]*(?:javascript|data|vbscript):/i.test(value) && /^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(value);
}

// src/types.ts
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
      links: fixes.filter((f) => f.type === "link" || f.type === "internal_link" || f.type === "orphan_link"),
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

// src/middleware.ts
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createDofolloRedirectMiddleware,
  createRedirectMiddleware,
  resolveDofolloRedirect
});
