import type { DofolloFixes, GenericFix } from "./types";
import { normalizeFixesShape } from "./types";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
const string = (value: unknown): string => typeof value === "string" ? value : "";

/** The pending endpoint uses WordPress delivery type names, including aliases. */
export function deliveryType(type: string): string {
  if (type === "link" || type === "links") return "internal_link";
  if (type === "titles") return "title";
  if (type === "broken_links") return "broken_link";
  if (type === "external_links") return "external_link";
  return type;
}

export function mapPendingFix(value: unknown, unmapped?: (id: string, reason: string) => void): GenericFix | null {
  if (!isRecord(value)) return null;
  const id = string(value.id), page_url = string(value.page_url), type = deliveryType(string(value.type));
  const reject = (reason: string) => { unmapped?.(id, reason); return null; };
  if (!id || !page_url || !type) return reject("missing id, type or page_url");
  const base = { id, type, page_url, source: "pending" as const, pending_delivery: true, status: string(value.status) || "approved", published_at: string(value.published_at) };
  const newValue = string(value.new_value);
  switch (type) {
    case "title":
      if (!newValue) return reject("title has no new_value");
      return { ...base, current_title: string(value.current_title), new_title: newValue };
    case "h1":
      if (!newValue) return reject("h1 has no new_value");
      // The API normally omits current_h1; the HTML renderer uses its sole-H1 fallback.
      return { ...base, current_h1: string(value.current_h1), new_h1: newValue };
    case "alt_text": {
      if (typeof value.new_value !== "string") return reject("alt_text has no new_value");
      const image_url = string(value.image_src) || string(value.image_url);
      if (!image_url) return reject("alt_text has no image_src/image_url");
      return { ...base, image_url, current_alt: string(value.current_alt), new_alt: newValue };
    }
    case "schema":
      if (!isRecord(value.schema_markup)) return reject("schema_markup is not an object");
      return { ...base, schema_markup: value.schema_markup };
    case "internal_link":
    case "orphan_link": {
      const target_url = newValue || string(value.target_url) || string(value.target_href);
      const anchor_text = string(value.anchor_text), operation = string(value.operation) || "insert";
      if (!target_url || (operation === "insert" && !anchor_text)) return reject("link is missing target URL or anchor_text");
      if (!["insert", "remove", "set_rel"].includes(operation)) return reject(`unsupported link operation: ${operation}`);
      return { ...base, target_url, target_href: string(value.target_href) || target_url, anchor_text, context: string(value.context), operation, rel: string(value.rel), no_follow: typeof value.no_follow === "boolean" ? value.no_follow : undefined };
    }
    case "broken_link":
      if (!string(value.broken_url)) return reject("broken_link has no broken_url");
      return { ...base, broken_url: string(value.broken_url), new_url: newValue, action_type: string(value.action_type), anchor_text: string(value.anchor_text), element_type: string(value.element_type) };
    case "external_link":
      if (!string(value.link_url)) return reject("external_link has no link_url");
      return { ...base, link_url: string(value.link_url), action_type: string(value.action_type) };
    default: return reject(`unsupported pending type: ${type}`);
  }
}

/** ID identity spans buckets and pages; published data always takes precedence. */
export function mergeDeliveryFixes(published: DofolloFixes, pending: GenericFix[]): DofolloFixes {
  const buckets: [string, GenericFix[] | undefined][] = Object.entries(published);
  const types: Record<string, string> = { titles: "title", h1: "h1", schema: "schema", links: "internal_link", alt_text: "alt_text", broken_links: "broken_link", external_links: "external_link" };
  const pendingIds = new Set(pending.map(f => f.id));
  const seen = new Set<string>(), result: GenericFix[] = [];
  for (const [bucket, entries] of buckets) for (const fix of entries ?? []) {
    if (fix.id && seen.has(fix.id)) continue;
    if (fix.id) seen.add(fix.id);
    result.push({ ...fix, type: deliveryType(fix.type || types[bucket] || bucket), source: "published", pending_delivery: pendingIds.has(fix.id) });
  }
  for (const fix of pending) {
    if (seen.has(fix.id)) continue;
    seen.add(fix.id); result.push(fix);
  }
  // Newly approved IDs must not be hidden behind older published titles/H1s
  // for the same page. Duplicate IDs above still retain published field values.
  result.sort((a, b) => Number(pendingIds.has(b.id)) - Number(pendingIds.has(a.id)));
  return normalizeFixesShape(result);
}
