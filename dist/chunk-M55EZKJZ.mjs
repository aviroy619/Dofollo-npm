// src/middleware.ts
import { NextResponse } from "next/server";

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
function imageMatches(src, target, baseUrl) {
  return imageMatchScore(src, target, baseUrl) > 0;
}
function findImageFix(src, fixes, baseUrl) {
  return fixes.find((f) => imageMatchScore(src, f.image_url, baseUrl) === 2) ?? fixes.find((f) => imageMatchScore(src, f.image_url, baseUrl) === 1);
}
function safeHref(value) {
  return !!value && !/^[\s\u0000-\u001f]*(?:javascript|data|vbscript):/i.test(value) && /^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(value);
}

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
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL(redirect.destination, request.url), redirect.permanent ? 308 : 307);
  };
}
function createRedirectMiddleware(redirects, options = {}) {
  return (request) => {
    try {
      const entry = Object.entries(redirects).find(([from]) => urlsMatch(from, request.url));
      if (entry && safeHref(entry[1]) && !urlsMatch(entry[1], request.url)) return NextResponse.redirect(new URL(entry[1], request.url), options.permanent === false ? 307 : 308);
    } catch {
    }
    return NextResponse.next();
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

export {
  createEmptyFixes,
  normalizeFixesShape,
  normalizeUrl,
  urlsMatch,
  imageMatches,
  findImageFix,
  safeHref,
  resolveDofolloRedirect,
  createDofolloRedirectMiddleware,
  createRedirectMiddleware
};
