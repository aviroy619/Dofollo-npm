import type { DofolloClientOptions, DofolloFixes, DofolloSiteFixes, Fix, GenericFix, SkippedFix } from "./types";
import { createEmptyFixes, normalizeFixesShape } from "./types";
import { urlsMatch } from "./normalise";
import { deliveryType, isRecord, mapPendingFix, mergeDeliveryFixes } from "./pending";

type Queue<T extends Fix> = { pending: Map<string, T>; seen: Set<string>; timer?: ReturnType<typeof setTimeout>; flush?: () => Promise<void> };
type DeliveryState = { applied: Map<string, Queue<Fix>>; skipped: Map<string, Queue<SkippedFix>>; heartbeats: Set<string> };
const processState = globalThis as typeof globalThis & { __rankMeRabbitNextV21?: DeliveryState };
const shared: DeliveryState = processState.__rankMeRabbitNextV21 ??= { applied: new Map(), skipped: new Map(), heartbeats: new Set() };
const alreadyApplied = (fix: Fix) => !!fix.applied_at || fix.status === "applied";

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
  // Validators are endpoint-specific, including every pending offset. They are
  // used only to recover 304 bodies, never as a second TTL cache over Next tags.
  private readonly validators = new Map<string, { etag?: string; payload: Record<string, unknown> }>();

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
  private deliveryKey() { return JSON.stringify([this.endpoint(""), this.apiKey]); }
  private log(reason: string, error?: unknown) { if (this.debug) console.debug("[RMR]", reason, error ?? ""); }
  private async heartbeat() {
    const key = this.deliveryKey();
    if (shared.heartbeats.has(key)) return;
    shared.heartbeats.add(key);
    try { await this.fetcher(this.endpoint("/connector/heartbeat"), { method: "POST", headers: { "X-RankMeRabbit-API-Key": this.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ package: "@rankmerabbit/next", version: "2.1.0", framework: "nextjs" }), cache: "no-store" }); }
    catch (error) { this.log("heartbeat failed", error); }
  }
  private async read(suffix: string): Promise<Record<string, unknown> | null> {
    const endpoint = this.endpoint(suffix), previous = this.validators.get(endpoint);
    const headers: Record<string, string> = { "X-RankMeRabbit-API-Key": this.apiKey };
    if (previous?.etag) headers["If-None-Match"] = previous.etag;
    try {
      const response = await this.fetcher(endpoint, { headers, next: { tags: ["rmr-fixes"], revalidate: this.revalidate } } as RequestInit & { next: { tags: string[]; revalidate: number } });
      if (response.status === 304) {
        if (!previous) this.log(`304 without cached body: ${suffix}`);
        return previous?.payload ?? null;
      }
      if (!response.ok) { if (response.status === 401) this.onUnauthorized?.(); this.log(`fix read returned ${response.status}: ${suffix}`); return null; }
      const raw: unknown = await response.json();
      if (!isRecord(raw) || raw.success === false) { this.log(`invalid fixes payload: ${suffix}`); return null; }
      const payload = isRecord(raw.data) ? raw.data : raw;
      this.validators.set(endpoint, { etag: response.headers.get("ETag") ?? undefined, payload });
      return payload;
    } catch (error) { this.log(`fix read failed: ${suffix}`, error); return null; }
  }
  private async readPending() {
    const fixes: GenericFix[] = [];
    let available = false, siteId = "", generatedAt = "";
    const pageIds = new Set<string>();
    for (let offset = 0; ; offset += 100) {
      const payload = await this.read(`/fixes/pending?limit=100&offset=${offset}`);
      if (!payload || !Array.isArray(payload.fixes)) { this.log("pending page unavailable", offset); break; }
      available = true;
      if (typeof payload.site_id === "string") siteId = payload.site_id;
      if (typeof payload.polled_at === "string") generatedAt = payload.polled_at;
      const items: unknown[] = payload.fixes;
      // A server ignoring offset must not cause an unbounded request loop.
      const pageId = JSON.stringify(items.map(item => isRecord(item) ? item.id : null));
      if (items.length >= 100 && pageIds.has(pageId)) { this.log("pending pagination did not advance", offset); break; }
      pageIds.add(pageId);
      for (const item of items) {
        const fix = mapPendingFix(item, (id, reason) => this.log(`pending fix ${id} not mapped: ${reason}`));
        if (fix) fixes.push(fix);
      }
      if (items.length < 100) break;
    }
    return { fixes, available, siteId, generatedAt };
  }
  async getFixes(): Promise<DofolloSiteFixes | null> {
    if (!this.siteId || !this.apiKey) { this.log("missing site ID or API key"); return null; }
    void this.heartbeat();
    try {
      const [published, pending] = await Promise.all([this.read("/fixes"), this.readPending()]);
      const publishedValue = published?.fixes;
      const validPublished = isRecord(publishedValue) || Array.isArray(publishedValue);
      if (!validPublished && !pending.available) return null;
      const publishedFixes = validPublished ? normalizeFixesShape(publishedValue as Partial<DofolloFixes> | GenericFix[]) : createEmptyFixes();
      this.latest = {
        siteId: typeof published?.site_id === "string" ? published.site_id : pending.siteId || this.siteId,
        generatedAt: typeof published?.generated_at === "string" ? published.generated_at : pending.generatedAt || new Date().toISOString(),
        fixes: mergeDeliveryFixes(publishedFixes, pending.fixes),
      };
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
      if (!match && this.debug) console.debug("[RMR] omitted", f.type, f.id, "different page; no skip reported");
      return match;
    })])) as unknown as DofolloFixes;
  }
  async getSchema(path: string) { return (await this.getFixesForPage(path)).schema; }
  async getTitle(path: string) { return (await this.getFixesForPage(path)).titles[0] ?? null; }
  async getH1(path: string) { return (await this.getFixesForPage(path)).h1[0] ?? null; }
  async getLinks(path: string) { return (await this.getFixesForPage(path)).links; }
  async getAltText(path: string) { return (await this.getFixesForPage(path)).alt_text; }
  async getBrokenLinks(path: string) { return (await this.getFixesForPage(path)).broken_links; }

  private queue<T extends Fix>(queues: Map<string, Queue<T>>): Queue<T> {
    const key = this.deliveryKey();
    let queue = queues.get(key);
    if (!queue) { queue = { pending: new Map(), seen: new Set() }; queues.set(key, queue); }
    return queue;
  }
  private schedule<T extends Fix>(queue: Queue<T>) {
    if (!queue.timer) {
      queue.timer = setTimeout(() => { void queue.flush?.(); }, 10000);
      (queue.timer as unknown as { unref?: () => void }).unref?.();
    }
  }
  /** Enqueue only emitted fixes. Reads and middleware never call this. */
  async confirmApplied(fixes: Fix[]): Promise<void> {
    const q = this.queue(shared.applied);
    for (const fix of fixes) {
      if (!fix.id || !fix.type) continue;
      shared.skipped.get(this.deliveryKey())?.pending.delete(fix.id);
      if (alreadyApplied(fix)) { q.pending.delete(fix.id); q.seen.add(fix.id); continue; }
      if (!q.seen.has(fix.id)) { q.seen.add(fix.id); q.pending.set(fix.id, { ...fix, type: deliveryType(fix.type) }); }
    }
    q.flush = async () => {
      if (q.timer) clearTimeout(q.timer);
      q.timer = undefined;
      const batch = [...q.pending.entries()].slice(0, 50);
      batch.forEach(([id]) => q.pending.delete(id));
      if (!batch.length) return;
      try {
        const response = await this.fetcher(this.endpoint("/fixes/applied"), { method: "POST", headers: { "X-RankMeRabbit-API-Key": this.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ fixes: batch.map(([, fix]) => ({ id: fix.id, type: fix.type })) }), cache: "no-store" });
        if (response.status === 401) this.onUnauthorized?.();
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok || !isRecord(body) || typeof body.confirmed !== "number") {
          batch.forEach(([id]) => q.seen.delete(id)); this.log(`confirmation failed: ${response.status}`);
        } else {
          const failures: unknown[] = Array.isArray(body.failures) ? body.failures : [];
          const failedIds = new Set(failures.flatMap(f => isRecord(f) && typeof f.id === "string" ? [f.id] : []));
          for (const [id, fix] of batch) {
            if (failedIds.has(id)) { q.seen.delete(id); this.log(`fix ${id} confirmation rejected`); }
            else if (fix.pending_delivery || fix.source === "pending") this.log(`pending fix ${id} applied+confirmed`);
          }
        }
      } catch (error) { batch.forEach(([id]) => q.seen.delete(id)); this.log("confirmation failed", error); }
      if (q.pending.size) this.schedule(q);
    };
    if (q.pending.size >= 50) void q.flush(); else if (q.pending.size) this.schedule(q);
  }
  /** Page-render misses only. Debounced and attempted at most once per ID/process. */
  async confirmSkipped(fixes: SkippedFix[]): Promise<void> {
    const q = this.queue(shared.skipped);
    for (const fix of fixes) {
      if (!fix.id || !fix.type || !fix.reason || alreadyApplied(fix) || shared.applied.get(this.deliveryKey())?.seen.has(fix.id) || q.seen.has(fix.id) || q.pending.has(fix.id)) continue;
      q.pending.set(fix.id, { ...fix, type: deliveryType(fix.type) });
    }
    q.flush = async () => {
      if (q.timer) clearTimeout(q.timer);
      q.timer = undefined;
      const batch = [...q.pending.values()].filter(f => !shared.applied.get(this.deliveryKey())?.seen.has(f.id)).slice(0, 50);
      for (const fix of batch) { q.pending.delete(fix.id); q.seen.add(fix.id); }
      if (!batch.length) { q.pending.clear(); return; }
      try {
        const response = await this.fetcher(this.endpoint("/fixes/skipped"), { method: "POST", headers: { "X-RankMeRabbit-API-Key": this.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ fixes: batch.map(f => ({ id: f.id, type: f.type, reason: f.reason })) }), cache: "no-store" });
        if (response.status === 401) this.onUnauthorized?.();
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok || !isRecord(body) || body.success !== true) this.log(`skip report failed: ${response.status}`);
        else {
          const errors: unknown[] = Array.isArray(body.errors) ? body.errors : [];
          const failedIds = new Set(errors.flatMap(f => isRecord(f) && typeof f.id === "string" ? [f.id] : []));
          for (const fix of batch) {
            if (failedIds.has(fix.id)) this.log(`fix ${fix.id} skip rejected`);
            else if (fix.pending_delivery || fix.source === "pending") this.log(`pending fix ${fix.id} skipped: ${fix.reason}`);
          }
        }
      } catch (error) { this.log("skip report failed", error); }
      // Deliberately never retry an attempted skip: at most once per process.
      if (q.pending.size) this.schedule(q);
    };
    if (q.pending.size) this.schedule(q);
  }
}
