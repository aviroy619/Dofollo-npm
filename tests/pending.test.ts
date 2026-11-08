import { afterEach, describe, expect, it, vi } from "vitest";
import { DofolloClient } from "../src/client";
import { createRankMeRabbit } from "../src/rankmerabbit";
import { createEmptyFixes } from "../src/types";
import { mapPendingFix, mergeDeliveryFixes } from "../src/pending";

const page = "https://www.example.com/a/";
const item = (id: string, type: string, fields: Record<string, unknown> = {}) => ({ id, type, page_url: page, status: "approved", new_value: "Replacement", ...fields });
type FetchInit = RequestInit & { next?: { tags: string[]; revalidate: number } };
type Post = { path: string; body: { fixes: { id: string; type: string; reason?: string }[] } };
let siteNumber = 0;
function api(options: { pending?: ReturnType<typeof item>[]; published?: Record<string, unknown>; etags?: boolean; failPublished?: boolean; failPending?: boolean; failSkips?: boolean } = {}) {
  const gets: { url: URL; init?: FetchInit }[] = [], posts: Post[] = [];
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith("/connector/heartbeat")) return Response.json({ status: "Connected" });
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as Post["body"];
      posts.push({ path: url.pathname, body });
      if (url.pathname.endsWith("/skipped")) return Response.json({ success: !options.failSkips, skipped: body.fixes.length, errors: [] }, { status: options.failSkips ? 500 : 200 });
      return Response.json({ confirmed: body.fixes.length, failed: 0, failures: [] });
    }
    gets.push({ url, init });
    const pending = url.pathname.endsWith("/pending");
    if (pending ? options.failPending : options.failPublished) return new Response(null, { status: 503 });
    const offset = Number(url.searchParams.get("offset") || "0");
    const etag = `"${pending ? `pending-${offset}` : "published"}"`;
    if (options.etags && new Headers(init?.headers).get("If-None-Match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
    const payload = pending ? { site_id: "example.com", fixes: (options.pending ?? []).slice(offset, offset + 100) } : { success: true, data: { site_id: "example.com", fixes: options.published ?? createEmptyFixes() } };
    return Response.json(payload, { headers: options.etags ? { ETag: etag } : {} });
  });
  return { fetcher, gets, posts, siteId: `pending-spec-${++siteNumber}`, apiKey: "key", revalidate: 123 };
}
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("pending field mapping", () => {
  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    ["title", {}, { type: "title", new_title: "Replacement", current_title: "" }],
    ["h1", {}, { type: "h1", new_h1: "Replacement", current_h1: "" }],
    ["alt_text", { image_src: "https://cdn.example/image.png" }, { type: "alt_text", new_alt: "Replacement", image_url: "https://cdn.example/image.png", current_alt: "" }],
    ["schema", { schema_markup: { "@type": "Article" } }, { type: "schema", schema_markup: { "@type": "Article" } }],
    ["link", { anchor_text: "rabbit", target_href: "/precise", context: "A rabbit", rel: "noopener", no_follow: true }, { type: "internal_link", target_url: "Replacement", target_href: "/precise", anchor_text: "rabbit", context: "A rabbit", rel: "noopener", no_follow: true, operation: "insert" }],
    ["internal_link", { anchor_text: "rabbit" }, { type: "internal_link", anchor_text: "rabbit" }],
    ["orphan_link", { anchor_text: "rabbit" }, { type: "orphan_link", anchor_text: "rabbit" }],
    ["broken_link", { broken_url: "/old", action_type: "replace", element_type: "a" }, { type: "broken_link", broken_url: "/old", new_url: "Replacement", action_type: "replace", element_type: "a" }],
    ["external_link", { link_url: "https://outside.example", action_type: "nofollow" }, { type: "external_link", link_url: "https://outside.example", action_type: "nofollow" }],
  ])("maps %s without changing its delivery ID", (type, extra, expected) => {
    expect(mapPendingFix(item("parent:3", String(type), extra))).toMatchObject({ id: "parent:3", page_url: page, source: "pending", pending_delivery: true, status: "approved", ...expected });
  });
  it("maps remove/set_rel links and explicit false no_follow", () => {
    expect(mapPendingFix(item("remove", "link", { new_value: "/target", operation: "remove", no_follow: false }))).toMatchObject({ operation: "remove", no_follow: false, target_href: "/target" });
    expect(mapPendingFix(item("rel", "link", { new_value: "/target", operation: "set_rel", rel: "sponsored" }))).toMatchObject({ operation: "set_rel", rel: "sponsored" });
  });
  it("reports unsupported/missing fields without inventing targets", () => {
    const unmapped = vi.fn();
    expect(mapPendingFix(item("bad-image", "alt_text"), unmapped)).toBeNull();
    expect(mapPendingFix(item("unknown", "future_type"), unmapped)).toBeNull();
    expect(unmapped).toHaveBeenCalledWith("bad-image", expect.stringContaining("image_src"));
  });
  it("deduplicates across published/pending and repeated pending pages; published values win", () => {
    const published = createEmptyFixes();
    published.schema.push({ id: "same", type: "schema", page_url: page, published_at: "", schema_markup: { "@type": "Published" } });
    const one = mapPendingFix(item("same", "schema", { schema_markup: { "@type": "Pending" } }));
    const two = mapPendingFix(item("title", "title"));
    if (!one || !two) throw new Error("invalid fixture");
    const merged = mergeDeliveryFixes(published, [one, two, one, two]);
    expect(merged.schema).toHaveLength(1);
    expect(merged.schema[0]).toMatchObject({ source: "published", pending_delivery: true, schema_markup: { "@type": "Published" } });
    expect(merged.titles).toHaveLength(1);
  });
});

it("pages pending offsets until a short page, with the same Next cache options as published", async () => {
  const server = api({ pending: Array.from({ length: 201 }, (_, n) => item(String(n), "h1")) });
  const data = await new DofolloClient(server).getFixes();
  expect(data?.fixes.h1).toHaveLength(201);
  expect(server.gets.filter(g => g.url.pathname.endsWith("/pending")).map(g => g.url.search)).toEqual(["?limit=100&offset=0", "?limit=100&offset=100", "?limit=100&offset=200"]);
  for (const get of server.gets) {
    expect(get.init?.next).toEqual({ tags: ["rmr-fixes"], revalidate: 123 });
    expect(new Headers(get.init?.headers).get("X-RankMeRabbit-API-Key")).toBe("key");
  }
  expect(server.posts).toEqual([]);
});

it("requests an empty trailing page for an exact limit and recovers endpoint-specific 304 bodies", async () => {
  const server = api({ pending: Array.from({ length: 100 }, (_, n) => item(String(n), "h1")), etags: true });
  const client = new DofolloClient(server);
  expect((await client.getFixes())?.fixes.h1).toHaveLength(100);
  expect((await client.getFixes())?.fixes.h1).toHaveLength(100);
  const validators = server.gets.filter(g => new Headers(g.init?.headers).has("If-None-Match"));
  expect(validators).toHaveLength(3);
  expect(validators.map(g => new Headers(g.init?.headers).get("If-None-Match")).sort()).toEqual(['"pending-0"', '"pending-100"', '"published"']);
  expect(server.posts).toEqual([]);
});

it("fails open independently for published and pending reads", async () => {
  const pending = api({ failPublished: true, pending: [item("new", "title")] });
  expect((await new DofolloClient(pending).getTitle("/a"))?.new_title).toBe("Replacement");
  const published = api({ failPending: true, published: { titles: [{ id: "old", page_url: page, new_title: "Published" }] } });
  expect((await new DofolloClient(published).getTitle("/a"))?.new_title).toBe("Published");
});

it("renders pending fixes, confirms only emitted values, and reports only rendered-page target misses", async () => {
  vi.useFakeTimers();
  const log = vi.spyOn(console, "debug").mockImplementation(() => {});
  const server = api({
    pending: [item("title", "title"), item("h1", "h1"), item("alt:2", "alt_text", { image_src: "https://cdn.example/cat.png" }), item("missing-alt:1", "alt_text", { image_src: "https://cdn.example/dog.png" }), item("link:3", "link", { new_value: "/care", anchor_text: "rabbit care", no_follow: true }), item("missing-link:4", "link", { new_value: "/missing", anchor_text: "absent anchor" }), item("schema", "schema", { schema_markup: { "@type": "Pending" } }), item("broken", "broken_link", { broken_url: "/old", new_value: "/new" }), item("other-page", "h1", { page_url: "https://example.com/other" })],
    published: { schema: [{ id: "schema", page_url: page, schema_markup: { "@type": "Published" } }] },
  });
  const rmr = createRankMeRabbit({ ...server, debug: true });
  await rmr.getPageSeo("/a");
  await vi.advanceTimersByTimeAsync(10000);
  expect(server.posts).toEqual([]);
  expect(await rmr.withSeo("/a", { title: "Fallback" })).toMatchObject({ title: "Replacement" });
  const html = await rmr.applyContentFixes("/a", '<h1>Original</h1><p>Read rabbit care</p><img src="/_next/image?url=https%3A%2F%2Fcdn.example%2Fcat.png&w=400"><a href="/old">old</a>');
  expect(html).toContain("<h1>Replacement</h1>");
  expect(html).toContain('href="/care" rel="nofollow"');
  expect(html).toContain('alt="Replacement"');
  expect(html).toContain('href="/new"');
  await rmr.RmrJsonLd({ path: "/a" });
  await rmr.RmrJsonLd({ path: "/a" });
  await vi.advanceTimersByTimeAsync(10000);
  const applied = server.posts.filter(p => p.path.endsWith("/applied")).flatMap(p => p.body.fixes);
  expect(applied.map(f => f.id).sort()).toEqual(["alt:2", "broken", "h1", "link:3", "schema", "title"]);
  expect(applied.find(f => f.id === "link:3")).toEqual({ id: "link:3", type: "internal_link" });
  expect(applied.every(f => Object.keys(f).sort().join(",") === "id,type")).toBe(true);
  const skipped = server.posts.filter(p => p.path.endsWith("/skipped")).flatMap(p => p.body.fixes);
  expect(skipped).toEqual(expect.arrayContaining([{ id: "missing-alt:1", type: "alt_text", reason: "image target not found in rendered HTML" }, { id: "missing-link:4", type: "internal_link", reason: "anchor text not found in eligible p/li text" }]));
  expect(skipped).toHaveLength(2);
  expect(log).toHaveBeenCalledWith("[RMR]", "pending fix h1 applied+confirmed", "");
  expect(log).toHaveBeenCalledWith("[RMR]", "pending fix missing-alt:1 skipped: image target not found in rendered HTML", "");
});

it("prioritizes a newly approved title ID over an older published title for that page", async () => {
  const server = api({ pending: [item("new-title", "title")], published: { titles: [{ id: "old-title", page_url: page, new_title: "Old" }] } });
  expect((await new DofolloClient(server).getTitle("/a"))?.id).toBe("new-title");
});

it("confirms the H1 explicitly used by a template and cancels a debounced HTML miss", async () => {
  vi.useFakeTimers();
  const server = api({ pending: [item("heading", "h1"), item("other", "h1", { page_url: "https://example.com/other" })] });
  const rmr = createRankMeRabbit(server);
  const seo = await rmr.getPageSeo("/a");
  expect(seo.h1).toBe("Replacement");
  await vi.advanceTimersByTimeAsync(10000);
  expect(server.posts).toEqual([]);
  await rmr.applyContentFixes("/a", "<p>Body rendered separately</p>");
  const beforeMark = server.gets.length;
  await rmr.markApplied("/a/", "h1");
  await rmr.markApplied("/a", "h1");
  expect(server.gets).toHaveLength(beforeMark);
  await vi.advanceTimersByTimeAsync(10000);
  expect(server.posts).toHaveLength(1);
  expect(server.posts[0].body).toEqual({ fixes: [{ id: "heading", type: "h1" }] });
});

it("skips ambiguous H1 targets once per ID/process, including across client instances", async () => {
  vi.useFakeTimers();
  const server = api({ pending: [item("ambiguous", "h1")] });
  const a = createRankMeRabbit(server), b = createRankMeRabbit(server);
  await a.applyContentFixes("/a", "<h1>One</h1><h1>Two</h1>");
  await b.applyContentFixes("/a", "<h1>One</h1><h1>Two</h1>");
  expect(server.posts).toEqual([]);
  await vi.advanceTimersByTimeAsync(10000);
  await b.applyContentFixes("/a", "<h1>One</h1><h1>Two</h1>");
  await vi.advanceTimersByTimeAsync(10000);
  expect(server.posts).toHaveLength(1);
  expect(server.posts[0].body).toEqual({ fixes: [{ id: "ambiguous", type: "h1", reason: "H1 target not found: current text absent and page has 2 h1 elements" }] });
});

it("does not retry a failed skip or invent skips during reads/image-component lookup", async () => {
  vi.useFakeTimers();
  const server = api({ pending: [item("missing", "alt_text", { image_src: "https://cdn.example/target.png" })], failSkips: true });
  const rmr = createRankMeRabbit(server);
  await rmr.getPageSeo("/a");
  await rmr.RmrImage({ path: "/a", src: "/unrelated.png", alt: "Unchanged", width: 1, height: 1 });
  await vi.advanceTimersByTimeAsync(10000);
  expect(server.posts).toEqual([]);
  await rmr.applyContentFixes("/a", "<p>No image</p>");
  await vi.advanceTimersByTimeAsync(10000);
  await rmr.applyContentFixes("/a", "<p>No image</p>");
  await vi.advanceTimersByTimeAsync(20000);
  expect(server.posts).toHaveLength(1);
});

it("confirms an unconfirmed published title, but does not repost known applied records", async () => {
  vi.useFakeTimers();
  const server = api({ published: { titles: [{ id: "unconfirmed", page_url: page, new_title: "Published", status: "published" }], schema: [{ id: "done", page_url: page, schema_markup: { "@type": "Article" }, status: "applied" }] } });
  const rmr = createRankMeRabbit(server);
  expect(await rmr.withSeo("/a")).toMatchObject({ title: "Published" });
  await rmr.RmrJsonLd({ path: "/a" });
  await vi.advanceTimersByTimeAsync(10000);
  expect(server.posts).toHaveLength(1);
  expect(server.posts[0].body).toEqual({ fixes: [{ id: "unconfirmed", type: "title" }] });
});

it("confirms matching pending H1/alt values already present without changing the HTML", async () => {
  vi.useFakeTimers();
  const server = api({ pending: [item("heading", "h1"), item("image", "alt_text", { image_src: "https://example.com/cat.png" })] });
  const rmr = createRankMeRabbit(server);
  const html = '<h1>Replacement</h1><img src="/cat.png" alt="Replacement">';
  expect(await rmr.applyContentFixes("/a", html)).toBe(html);
  await vi.advanceTimersByTimeAsync(10000);
  expect(server.posts).toHaveLength(1);
  expect(server.posts[0].body.fixes.map(f => f.id).sort()).toEqual(["heading", "image"]);
});

it("applies pending link remove/set_rel operations instead of inserting them", async () => {
  vi.useFakeTimers();
  const server = api({ pending: [item("remove:0", "link", { new_value: "/remove", operation: "remove" }), item("rel:1", "link", { new_value: "/rel", operation: "set_rel", rel: "noopener", no_follow: true })] });
  const rmr = createRankMeRabbit(server);
  const html = await rmr.applyContentFixes("/a", '<p><a href="/remove">Keep text</a><a href="/rel">Keep link</a></p>');
  expect(html).toContain("<p>Keep text");
  expect(html).toContain('href="/rel" rel="noopener nofollow"');
  await vi.advanceTimersByTimeAsync(10000);
  expect(server.posts.flatMap(p => p.body.fixes).map(f => f.id).sort()).toEqual(["rel:1", "remove:0"]);
});
