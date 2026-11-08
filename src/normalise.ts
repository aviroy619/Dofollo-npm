/** Shared read-side identity; meaningful queries and path case are retained. */
export function normalizeUrl(value: string, baseUrl?: string): string {
  if (!value?.trim()) return "";
  try {
    const relative = !/^(https?:)?\/\//i.test(value);
    const base = baseUrl && /^https?:\/\//i.test(baseUrl) ? baseUrl : undefined;
    const u = new URL(value.trim(), base ?? "https://rmr.invalid");
    if (!/^https?:$/.test(u.protocol)) return "";
    u.protocol = "https:";
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    u.hash = "";
    u.pathname = u.pathname.replace(/\/+$/, "") || "/";
    for (const key of [...u.searchParams.keys()]) if (/^(utm_.*|gclid|fbclid)$/i.test(key)) u.searchParams.delete(key);
    u.searchParams.sort();
    return relative && !base ? u.pathname + u.search : u.toString();
  } catch { return ""; }
}
export function urlsMatch(a: string, b: string, baseUrl?: string): boolean {
  const base = baseUrl && /^https?:\/\//i.test(baseUrl) ? baseUrl : undefined;
  const absolute = (v: string) => /^(https?:)?\/\//i.test(v);
  const left = normalizeUrl(a, base), right = normalizeUrl(b, base);
  if (!left || !right) return false;
  if (!base && (!absolute(a) || !absolute(b))) {
    const path = (v: string) => { const u = new URL(v, "https://rmr.invalid"); return u.pathname + u.search; };
    return path(left) === path(right);
  }
  return left === right;
}
function imageMatchScore(src: string, target: string, baseUrl?: string): number {
  const unwrap = (value: string) => {
    try { const u = new URL(value, "https://rmr.invalid"); return u.pathname === "/_next/image" ? u.searchParams.get("url") || value : value; }
    catch { return value; }
  };
  const a = unwrap(src), b = unwrap(target);
  if (urlsMatch(a, b, baseUrl)) return 2;
  try {
    const filename = (s: string) => decodeURIComponent(new URL(s, "https://rmr.invalid").pathname.split("/").pop() || "");
    return !!filename(a) && filename(a) === filename(b) ? 1 : 0;
  } catch { return 0; }
}
export function imageMatches(src: string, target: string, baseUrl?: string): boolean { return imageMatchScore(src, target, baseUrl) > 0; }
export function findImageFix<T extends { image_url: string }>(src: string, fixes: T[], baseUrl?: string): T | undefined {
  return fixes.find(f => imageMatchScore(src, f.image_url, baseUrl) === 2) ?? fixes.find(f => imageMatchScore(src, f.image_url, baseUrl) === 1);
}
export function safeHref(value: string): boolean {
  return !!value && !/^[\s\u0000-\u001f]*(?:javascript|data|vbscript):/i.test(value) && /^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(value);
}
