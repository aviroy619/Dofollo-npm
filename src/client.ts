import type { DofolloClientOptions, DofolloFixes, DofolloSiteFixes, Fix, GenericFix } from "./types";
import { createEmptyFixes, normalizeFixesShape } from "./types";
import { urlsMatch } from "./normalise";

type Queue = { pending: Map<string, Fix>; seen: Set<string>; timer?: ReturnType<typeof setTimeout>; flush?: () => Promise<void> };
const processState = globalThis as typeof globalThis & { __rankMeRabbitNextV2?: { queues: Map<string, Queue>; heartbeats: Set<string> } };
const shared = processState.__rankMeRabbitNextV2 ??= { queues: new Map(), heartbeats: new Set() };
const { queues, heartbeats } = shared;
/** @deprecated Prefer createRankMeRabbit(). Kept for v1 integrations. */
export class DofolloClient {
  private readonly siteId: string;
  private readonly apiKey: string;
  private readonly apiUrl: string;
  private readonly revalidate: number;
  private readonly fetcher: typeof fetch;
  private readonly debug: boolean;
  private readonly onUnauthorized?: () => void;
  private latest: DofolloSiteFixes | null = null;
  constructor(options: DofolloClientOptions) {
    this.siteId = options.siteId || process.env.RMR_SITE_ID || process.env.DOFOLLO_SITE_ID || "";
    this.apiKey = options.apiKey || process.env.RMR_API_KEY || process.env.DOFOLLO_API_KEY || "";
    this.apiUrl = (options.apiUrl ?? "https://api.rankmerabbit.com").replace(/\/$/, "");
    this.revalidate = options.revalidate ?? options.cacheTtl ?? 3600;
    this.fetcher = options.fetcher ?? fetch;
    this.debug = options.debug ?? false;
    this.onUnauthorized = options.onUnauthorized;
  }
  private endpoint(suffix: string) { return `${this.apiUrl}/api/public/v1/sites/${encodeURIComponent(this.siteId)}${suffix}`; }
  private log(reason: string, error?: unknown) { if (this.debug) console.debug("[RMR]", reason, error ?? ""); }
  private async heartbeat() {
    const key = this.endpoint("") + this.apiKey;
    if (heartbeats.has(key)) return;
    heartbeats.add(key);
    try { await this.fetcher(this.endpoint("/connector/heartbeat"), { method: "POST", headers: { "X-RankMeRabbit-API-Key": this.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ package: "@rankmerabbit/next", version: "2.0.0", framework: "nextjs" }), cache: "no-store" }); }
    catch (error) { this.log("heartbeat failed", error); }
  }
  async getFixes(): Promise<DofolloSiteFixes | null> {
    if (!this.siteId || !this.apiKey) { this.log("missing site ID or API key"); return null; }
    void this.heartbeat();
    try {
      const response = await this.fetcher(this.endpoint("/fixes"), {
        headers: { "X-RankMeRabbit-API-Key": this.apiKey },
        next: { tags: ["rmr-fixes"], revalidate: this.revalidate },
      } as RequestInit & { next: { tags: string[]; revalidate: number } });
      if (!response.ok) { if (response.status === 401) this.onUnauthorized?.(); this.log(`fix read returned ${response.status}`); return null; }
      const raw = await response.json();
      const payload = raw.data ?? raw;
      if (!payload.fixes || raw.success === false) { this.log("invalid fixes payload"); return null; }
      const fixes = normalizeFixesShape(payload.fixes);
      const types: Record<string, string> = { titles: "title", h1: "h1", schema: "schema", links: "internal_link", alt_text: "alt_text", broken_links: "broken_link", external_links: "external_link" };
      for (const [bucket, entries] of Object.entries(fixes)) for (const fix of entries ?? []) fix.type ||= types[bucket] ?? bucket;
      this.latest = { siteId: payload.site_id, generatedAt: payload.generated_at, fixes };
      return this.latest;
    } catch (error) { this.log("fix read failed", error); return null; }
  }
  /** Cache-only: middleware never fetches or confirms. */
  getCachedFixes(): DofolloSiteFixes | null { return this.latest; }
  async getFixesForPage(path: string): Promise<DofolloFixes> {
    if (!path?.trim()) return createEmptyFixes();
    const all = await this.getFixes();
    if (!all) return createEmptyFixes();
    const buckets: [string, GenericFix[] | undefined][] = Object.entries(all.fixes);
    return Object.fromEntries(buckets.map(([key, fixes]) => [key, (fixes ?? []).filter(f => {
      const match = urlsMatch(f.page_url, path);
      if (!match && this.debug) console.debug("[RMR] skipped", f.type, f.id, "page URL does not match requested path");
      return match;
    })])) as unknown as DofolloFixes;
  }
  async getSchema(path: string) { return (await this.getFixesForPage(path)).schema; }
  async getTitle(path: string) { return (await this.getFixesForPage(path)).titles[0] ?? null; }
  async getH1(path: string) { return (await this.getFixesForPage(path)).h1[0] ?? null; }
  async getLinks(path: string) { return (await this.getFixesForPage(path)).links; }
  async getAltText(path: string) { return (await this.getFixesForPage(path)).alt_text; }
  async getBrokenLinks(path: string) { return (await this.getFixesForPage(path)).broken_links; }
  /** Enqueue only fixes actually emitted by a renderer. Never call from middleware. */
  async confirmApplied(fixes: Fix[]): Promise<void> {
    const key = this.endpoint("/fixes/applied") + this.apiKey;
    let queue = queues.get(key);
    if (!queue) { queue = { pending: new Map(), seen: new Set() }; queues.set(key, queue); }
    const q = queue;
    for (const fix of fixes) {
      if (!fix.id || !fix.type) { this.log("confirmation skipped: missing fix identity"); continue; }
      const type = fix.type === "link" ? "internal_link" : fix.type;
      const id = `${type}:${fix.id}`;
      if (!q.seen.has(id)) { q.seen.add(id); q.pending.set(id, { id: fix.id, type }); }
    }
    const schedule = () => {
      if (!q.timer) { q.timer = setTimeout(() => { void q.flush?.(); }, 10000); (q.timer as unknown as { unref?: () => void }).unref?.(); }
    };
    q.flush = async () => {
      if (q.timer) clearTimeout(q.timer);
      q.timer = undefined;
      const batch = [...q.pending.entries()].slice(0, 50);
      batch.forEach(([id]) => q.pending.delete(id));
      if (!batch.length) return;
      try {
        const result = await this.fetcher(this.endpoint("/fixes/applied"), { method: "POST", headers: { "X-RankMeRabbit-API-Key": this.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ fixes: batch.map(([, fix]) => fix) }), cache: "no-store" });
        if (!result.ok) { batch.forEach(([id]) => q.seen.delete(id)); if (result.status === 401) this.onUnauthorized?.(); this.log(`confirmation returned ${result.status}`); }
        else {
          const resultBody = await result.json().catch(() => null);
          for (const failure of resultBody?.failures ?? []) { q.seen.delete(`${failure.type}:${failure.id}`); this.log(`confirmation rejected: ${failure.reason ?? "unknown reason"}`); }
        }
      } catch (error) { batch.forEach(([id]) => q.seen.delete(id)); this.log("confirmation failed", error); }
      if (q.pending.size) schedule();
    };
    if (q.pending.size >= 50) void q.flush(); else if (q.pending.size) schedule();
  }
}
