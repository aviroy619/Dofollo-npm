import { createElement, Fragment } from "react";
import type { Metadata } from "next";
import Image, { type ImageProps } from "next/image";
import { DofolloClient } from "./client";
import { applyContentFixes as editHTML } from "./utils";
import { findImageFix, normalizeUrl, safeHref, urlsMatch } from "./normalise";
import type { DofolloClientOptions, DofolloFixes, Fix, H1Fix, SkippedFix } from "./types";

/** Only supplied RMR fields override application metadata. */
export function mergeMetadata(base: Metadata, values: Metadata): Metadata {
  const defined = (object: object) => Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined && v !== null));
  const supplied = defined(values);
  const merged: Metadata = { ...base, ...supplied };
  if (values.alternates) merged.alternates = { ...base.alternates, ...defined(values.alternates) };
  if (values.openGraph) merged.openGraph = { ...base.openGraph, ...defined(values.openGraph) } as Metadata["openGraph"];
  if (values.robots && typeof values.robots === "object" && typeof base.robots === "object") {
    merged.robots = { ...base.robots, ...defined(values.robots) };
    if (values.robots.googleBot && typeof values.robots.googleBot === "object" && base.robots?.googleBot && typeof base.robots.googleBot === "object") merged.robots.googleBot = { ...base.robots.googleBot, ...defined(values.robots.googleBot) };
  }
  return merged;
}

export function metadataForFixes(fixes: DofolloFixes): { metadata: Metadata; applied: Fix[] } {
  const metadata: Metadata = {};
  const applied: Fix[] = [];
  const title = fixes.titles.find(f => !!f.new_title);
  if (title) { metadata.title = title.new_title; applied.push(title); }
  const description = fixes.meta_description?.find(f => !!f.new_description);
  if (description) { metadata.description = description.new_description; applied.push(description); }
  const canonical = fixes.canonical?.find(f => !!f.new_canonical && safeHref(f.new_canonical));
  if (canonical) { metadata.alternates = { canonical: canonical.new_canonical }; applied.push(canonical); }
  const hasFields = (value: unknown) => typeof value === "string" ? value.length > 0 : !!value && typeof value === "object" && Object.values(value).some(v => v !== undefined && v !== null);
  const og = fixes.og?.find(f => hasFields(f.openGraph) || hasFields(f.robots));
  if (og) { if (og.openGraph) metadata.openGraph = og.openGraph; if (og.robots) metadata.robots = og.robots; applied.push(og); }
  return { metadata, applied };
}

export type RankMeRabbitOptions = Partial<Pick<DofolloClientOptions, "siteId" | "apiKey">> & Omit<DofolloClientOptions, "siteId" | "apiKey">;

/** Server-only configuration: never pass this object or API keys to a Client Component. */
export function createRankMeRabbit(options: RankMeRabbitOptions = {}) {
  const client = new DofolloClient({ ...options, siteId: options.siteId ?? "", apiKey: options.apiKey ?? "" });
  const confirm = (fixes: Fix[]) => { void client.confirmApplied(fixes); };
  const skip = (fixes: SkippedFix[]) => { void client.confirmSkipped(fixes); };
  const pageHeadings = new Map<string, H1Fix | undefined>();
  async function getPageSeo(path: string) {
    const fixes = await client.getFixesForPage(path);
    pageHeadings.set(normalizeUrl(path), fixes.h1[0]);
    return { h1: fixes.h1[0]?.new_h1, h1Fix: fixes.h1[0], metadata: metadataForFixes(fixes).metadata, schemas: fixes.schema, fixes };
  }
  /** Call after a template emits getPageSeo(path).h1. Reuses the read's ID, with no refetch. */
  async function markApplied(path: string, kind: "h1"): Promise<void> {
    if (kind !== "h1") return;
    const key = normalizeUrl(path);
    const fix = pageHeadings.has(key) ? pageHeadings.get(key) : [...pageHeadings.entries()].find(([page]) => urlsMatch(page, path))?.[1];
    if (fix?.new_h1) await client.confirmApplied([fix]);
    else if (options.debug) console.debug("[RMR] H1 confirmation omitted: read getPageSeo(path) and render its h1 first");
  }
  async function withSeo(path: string, base: Metadata = {}): Promise<Metadata> {
    try {
      const { fixes } = await getPageSeo(path);
      const { metadata, applied } = metadataForFixes(fixes);
      const result = mergeMetadata(base, metadata);
      if (options.debug) for (const fix of [...fixes.titles, ...(fixes.meta_description ?? []), ...(fixes.canonical ?? []), ...(fixes.og ?? [])]) console.debug("[RMR] metadata", fix.type, fix.id, applied.includes(fix) ? "emitted supplied value" : "skipped: no supplied value, unsafe canonical, or newer fix selected");
      confirm(applied);
      return result;
    } catch (error) { if (options.debug) console.debug("[RMR] metadata unchanged", error); return base; }
  }
  async function RmrJsonLd({ path }: { path: string }) {
    if (!path?.trim()) { if (options.debug) console.debug("[RMR] schema skipped: path required"); return null; }
    try {
      const { schemas } = await getPageSeo(path);
      const elements = schemas.map((fix, index) => {
        const json = JSON.stringify(fix.schema_markup).replace(/</g, "\\u003c");
        return createElement("script", { key: fix.id || index, type: "application/ld+json", dangerouslySetInnerHTML: { __html: json } });
      });
      if (options.debug) console.debug("[RMR] schema emitted", schemas.map(f => f.id));
      confirm(schemas);
      return createElement(Fragment, null, ...elements);
    } catch (error) { if (options.debug) console.debug("[RMR] schema skipped", error); return null; }
  }
  async function RmrLayoutJsonLd({ resolvePath }: { resolvePath: () => string | Promise<string> }) {
    try { return await RmrJsonLd({ path: await resolvePath() }); } catch { return null; }
  }
  async function applyContentFixes(path: string, html: string): Promise<string> {
    try { return editHTML(html, (await getPageSeo(path)).fixes, { baseUrl: path.startsWith("http") ? path : undefined, debug: options.debug, onApplied: confirm, onSkipped: skip }); }
    catch { return html; }
  }
  async function RmrImage({ path, ...props }: ImageProps & { path: string }) {
    try {
      const { fixes } = await getPageSeo(path);
      const source = typeof props.src === "string" ? props.src : "default" in props.src ? props.src.default.src : props.src.src;
      const fix = findImageFix(source, fixes.alt_text);
      if (options.debug) console.debug("[RMR] image", fix?.id, fix ? props.alt === fix.new_alt ? "matched alt already present; emitted unchanged" : "matched alt fix" : "skipped: image URL and filename did not match");
      if (fix) { confirm([fix]); return createElement(Image, { ...props, alt: fix.new_alt }); }
    } catch (error) { if (options.debug) console.debug("[RMR] image unchanged", error); }
    return createElement(Image, props);
  }
  function redirectFor(path: string): string | null {
    const fix = client.getCachedFixes()?.fixes.broken_links.find(f => urlsMatch(f.broken_url, path) && safeHref(f.new_url) && !urlsMatch(f.new_url, path));
    return fix?.new_url ?? null;
  }
  /** Pages Router data helper; confirm h1Fix only when the template uses it. */
  async function getServerSideSeo(path: string, base: Metadata = {}) {
    const seo = await getPageSeo(path);
    return { ...seo, metadata: await withSeo(path, base) };
  }
  return { getPageSeo, markApplied, withSeo, RmrJsonLd, RmrLayoutJsonLd, applyContentFixes, RmrImage, redirectFor, confirm, getServerSideSeo };
}
