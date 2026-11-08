import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { normalizeUrl, urlsMatch } from "../src/normalise";
import { applyContentFixes } from "../src/utils";
import { createEmptyFixes } from "../src/types";
import { DofolloClient } from "../src/client";
import { mergeMetadata } from "../src/rankmerabbit";
import { verifyWebhookSignature, createRevalidateRoute } from "../src/revalidate";
import { DofolloSchema } from "../src/components/DofolloSchema";

const cache = vi.hoisted(() => ({ revalidateTag: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
describe("page identity", () => {
  it("normalizes hosts, schemes, slash, hash and tracking without losing semantic queries", () => {
    expect(normalizeUrl("http://WWW.Example.com/About/?utm_source=x&gclid=y&id=2#title")).toBe("https://example.com/About?id=2");
    expect(urlsMatch("/About?fbclid=x", "https://example.com/About/")).toBe(true);
    expect(urlsMatch("/about?id=1", "/about?id=2")).toBe(false);
    expect(urlsMatch("https://one.example/a", "https://two.example/a")).toBe(false);
    expect(normalizeUrl("https://example.com")).toBe("https://example.com/");
  });
});

it("merges every metadata field without dropping application values", () => {
  expect(mergeMetadata({ title: "App", description: "Keep", alternates: { canonical: "/old", languages: { en: "/en" } }, openGraph: { title: "App OG", siteName: "Site" }, robots: { index: true, follow: true } }, { title: "RMR", alternates: { canonical: "/new" }, openGraph: { title: "RMR OG" }, robots: { index: false } })).toEqual({ title: "RMR", description: "Keep", alternates: { canonical: "/new", languages: { en: "/en" } }, openGraph: { title: "RMR OG", siteName: "Site" }, robots: { index: false, follow: true } });
});

describe("HTML fixes", () => {
  it("uses sole H1 fallback, next/image underlying URL, and broken link replacement", () => {
    const f = createEmptyFixes();
    f.h1.push({ id: "h", type: "h1", page_url: "/", current_h1: "Stale", new_h1: "Better <title>", published_at: "" });
    f.alt_text.push({ id: "a", type: "alt_text", page_url: "/", image_url: "https://cdn.example/cat.jpg", current_alt: "", new_alt: "A cat", published_at: "" });
    f.broken_links.push({ id: "b", type: "broken_link", page_url: "/", broken_url: "http://www.example.com/old/", new_url: "/new", anchor_text: "old", published_at: "" });
    const applied = vi.fn();
    const html = applyContentFixes('<h1 class="hero">Different</h1><img src="/_next/image?url=https%3A%2F%2Fcdn.example%2Fcat.jpg&w=600&q=75"><a href="https://example.com/old?utm_source=a">old</a>', f, { onApplied: applied });
    expect(html).toContain('class="hero">Better &lt;title&gt;</h1>');
    expect(html).toContain('alt="A cat"');
    expect(html).toContain('href="/new"');
    expect(applied.mock.calls[0][0]).toHaveLength(3);
  });
  it("does not replace ambiguous headings, and matches image filenames", () => {
    const f = createEmptyFixes();
    f.h1.push({ id: "h", type: "h1", page_url: "/", current_h1: "Missing", new_h1: "New", published_at: "" });
    f.alt_text.push({ id: "a", type: "alt_text", page_url: "/", image_url: "https://cdn.example/cat.jpg", current_alt: "", new_alt: "Cat", published_at: "" });
    const result = applyContentFixes('<h1>One</h1><h1>Two</h1><img src=/uploads/cat.jpg>', f);
    expect(result).toContain("<h1>One</h1><h1>Two</h1>");
    expect(result).toContain('alt="Cat"');
  });
  it("inserts one contextual link and excludes protected ancestors", () => {
    const f = createEmptyFixes();
    f.links.push({ id: "l", type: "internal_link", page_url: "/", anchor_text: "rabbit", target_url: "/rabbits", context: "The second rabbit", published_at: "" });
    const html = '<h1>rabbit</h1><p><code>rabbit</code><button>rabbit</button>First rabbit.</p><p>The second rabbit is here.</p><li>rabbit</li>';
    const result = applyContentFixes(html, f);
    expect(result).toContain('The second <a href="/rabbits">rabbit</a>');
    expect(result.match(/href="\/rabbits"/g)).toHaveLength(1);
    expect(result).toContain("<code>rabbit</code><button>rabbit</button>");
    expect(applyContentFixes(result, f)).toBe(result);
  });
  it("supports external rel changes and fails open on unsafe targets", () => {
    const f = createEmptyFixes();
    f.external_links.push({ id: "e", type: "external_link", page_url: "/", link_url: "https://example.com", action_type: "nofollow" });
    f.links.push({ id: "l", type: "internal_link", page_url: "/", anchor_text: "rabbit", target_url: "javascript:alert(1)", context: "", published_at: "" });
    const result = applyContentFixes('<p>rabbit <a href="https://example.com" rel="noopener">hello</a></p>', f);
    expect(result).toContain('rel="noopener nofollow"');
    expect(result).not.toContain("javascript:");
  });
  it("preserves inline markup when an anchor spans text nodes", () => {
    const f = createEmptyFixes();
    f.links.push({ id: "inline", type: "internal_link", page_url: "/", anchor_text: "rabbit care", target_url: "/care", context: "", published_at: "" });
    expect(applyContentFixes("<p>Read rabbit <em>care</em> today.</p>", f)).toContain('<a href="/care">rabbit <em>care</em></a>');
  });
  it("prefers an exact image URL over an earlier filename fallback", () => {
    const f = createEmptyFixes();
    f.alt_text.push({ id: "fallback", type: "alt_text", page_url: "/", image_url: "https://other.example/cat.jpg", current_alt: "", new_alt: "Wrong", published_at: "" }, { id: "exact", type: "alt_text", page_url: "/", image_url: "https://cdn.example/cat.jpg", current_alt: "", new_alt: "Exact", published_at: "" });
    expect(applyContentFixes('<img src="https://cdn.example/cat.jpg">', f)).toContain('alt="Exact"');
  });
});

it("never emits site-wide schema when the deprecated helper lacks a path", async () => {
  const client = { getFixes: vi.fn(), getSchema: vi.fn() };
  expect(await DofolloSchema({ client })).toBeNull();
  expect(client.getFixes).not.toHaveBeenCalled();
  expect(client.getSchema).not.toHaveBeenCalled();
});

it("never confirms reads and batches/deduplicates render confirmations across clients", async () => {
  vi.useFakeTimers();
  const fetcher = vi.fn(async (url: string | URL | Request) => new Response(JSON.stringify(String(url).endsWith("/fixes") ? { site_id: "test-dedupe", fixes: createEmptyFixes() } : { confirmed: 1, failures: [] }), { status: 200 }));
  const a = new DofolloClient({ siteId: "test-dedupe", apiKey: "key", fetcher });
  const b = new DofolloClient({ siteId: "test-dedupe", apiKey: "key", fetcher });
  await a.getFixes(); await a.getFixes();
  expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith("/fixes/applied"))).toHaveLength(0);
  await a.confirmApplied([{ id: "one", type: "title" }]);
  await b.confirmApplied([{ id: "one", type: "title" }]);
  await vi.advanceTimersByTimeAsync(10000);
  expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith("/fixes/applied"))).toHaveLength(1);
  expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith("/connector/heartbeat"))).toHaveLength(1);
});

it("flushes at 50 IDs", async () => {
  const fetcher = vi.fn(async () => new Response('{"confirmed":50,"failures":[]}'));
  const c = new DofolloClient({ siteId: "fifty", apiKey: "key", fetcher });
  await c.confirmApplied(Array.from({ length: 50 }, (_, i) => ({ id: String(i), type: "title" })));
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("verifies raw-byte HMAC and rejects stale, future, tampered, malformed and missing signatures", async () => {
  const body = '{"paths":["/about"],"version":"v1"}';
  const secret = "test-secret", t = 1700000000;
  const signature = `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
  expect(verifyWebhookSignature(body, signature, secret, t * 1000)).toBe(true);
  expect(verifyWebhookSignature(body, signature, secret, (t + 301) * 1000)).toBe(false);
  expect(verifyWebhookSignature(body, signature, secret, (t - 301) * 1000)).toBe(false);
  expect(verifyWebhookSignature(body + " ", signature, secret, t * 1000)).toBe(false);
  expect(verifyWebhookSignature(body, null, secret, t * 1000)).toBe(false);
  expect(verifyWebhookSignature(body, "bad", secret, t * 1000)).toBe(false);
  const route = createRevalidateRoute({ secret });
  expect((await route(new Request("https://site.example/api/rmr", { method: "POST", body }))).status).toBe(401);
});

it("expires the fetch tag and revalidates only authenticated paths", async () => {
  const secret = "route-secret", timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({ paths: ["/about", "/about", "/blog"], version: "v2" });
  const signature = `t=${timestamp},v1=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
  const route = createRevalidateRoute({ secret });
  const response = await route(new Request("https://site.example/api/rmr", { method: "POST", body, headers: { "X-RMR-Signature": signature } }));
  expect(response.status).toBe(200);
  expect(cache.revalidateTag).toHaveBeenCalledWith("rmr-fixes", { expire: 0 });
  expect(cache.revalidatePath.mock.calls).toEqual([["/about"], ["/blog"]]);
});
