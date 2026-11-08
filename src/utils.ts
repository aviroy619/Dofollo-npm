import { parseDocument, DomUtils } from "htmlparser2";
import type { Element } from "domhandler";
import type { ApplyContentFixOptions, DofolloFixes, Fix, LinkFix, SkippedFix } from "./types";
import { normalizeFixesShape } from "./types";
import { findImageFix, imageMatches, normalizeUrl as normalizePageUrl, safeHref, urlsMatch } from "./normalise";
/** @deprecated Prefer page-scoped factory helpers, which share this normalization. */
export function normalizeUrl(value: string, baseUrl?: string): string { return normalizePageUrl(value, baseUrl); }

type Node = ReturnType<typeof parseDocument>["children"][number];
type Container = Node | ReturnType<typeof parseDocument>;
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const text = (n: Container) => DomUtils.textContent(n);
const normalizedText = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
const isTag = (n: Container): n is Element => "name" in n && "attribs" in n;
function walk(n: Container, visit: (n: Node) => void) { if (n.type !== "root") visit(n as Node); if ("children" in n) [...n.children].forEach(c => walk(c, visit)); }
function replace(n: Node, nodes: Node[]) {
  const parent = n.parent;
  if (!parent) return;
  const at = parent.children.indexOf(n);
  parent.children.splice(at, 1, ...nodes);
  parent.children.forEach((c, i, all) => { c.parent = parent; c.prev = all[i - 1] ?? null; c.next = all[i + 1] ?? null; });
}

/** @deprecated Use the factory's page-scoped applyContentFixes. Edits trusted HTML, not a sanitizer. */
export function applyContentFixes(html: string, fixes: Partial<DofolloFixes> | null | undefined, options: ApplyContentFixOptions = {}): string {
  try {
    const doc = parseDocument(html, { decodeEntities: true });
    const f = normalizeFixesShape(fixes);
    const baseUrl = /^https?:\/\//i.test(options.baseUrl ?? "") ? options.baseUrl : Object.values(f).flatMap(bucket => bucket ?? []).find(fix => /^https?:\/\//i.test(fix.page_url))?.page_url;
    const applied: Fix[] = [];
    const skipped: SkippedFix[] = [];
    let modified = false;
    const done = (fix: Fix, changed = true) => { applied.push(fix); modified ||= changed; if (options.debug) console.debug("[RMR] applied", fix.type, fix.id); };
    const miss = (fix: Fix, reason: string) => { skipped.push({ ...fix, reason }); };
    const elements: Element[] = [];
    walk(doc, n => { if (isTag(n)) elements.push(n); });
    const h1s = elements.filter(n => isTag(n) && n.name === "h1");
    const originalHeadings = new Map(h1s.map(n => [n, normalizedText(text(n))]));
    const usedH1 = new Set<Node>();
    for (const fix of f.h1) {
      if (!fix.new_h1) continue;
      const current = normalizedText(fix.current_h1);
      const n = (current ? h1s.find(n => !usedH1.has(n) && originalHeadings.get(n) === current) : undefined) ?? (h1s.length === 1 && !usedH1.has(h1s[0]) ? h1s[0] : undefined);
      if (n) {
        const changed = text(n) !== fix.new_h1;
        if (changed) {
          n.children = parseDocument(escape(fix.new_h1)).children;
          n.children.forEach(c => { c.parent = n; });
        }
        usedH1.add(n); done(fix, changed);
      } else if (h1s.length !== 1 && (!current || ![...originalHeadings.values()].includes(current))) {
        miss(fix, `H1 target not found: current text absent and page has ${h1s.length} h1 elements`);
      }
    }
    for (const n of elements) {
      if (!isTag(n)) continue;
      if (n.name === "img") {
        const fix = findImageFix(n.attribs.src || "", f.alt_text, baseUrl);
        if (fix) { const changed = n.attribs.alt !== fix.new_alt; n.attribs.alt = fix.new_alt; done(fix, changed); }
      }
      if (n.name !== "a") continue;
      const href = n.attribs.href || "";
      const removal = f.external_links.find(f => /^(remove|remove_link)$/.test(f.action_type) && urlsMatch(href, f.link_url, baseUrl));
      if (removal) { replace(n, n.children); done(removal); continue; }
      const broken = f.broken_links.find(f => urlsMatch(href, f.broken_url, baseUrl));
      if (broken) {
        const action = broken.action_type;
        if (action === "remove" || action === "remove_link") { replace(n, n.children); done(broken); continue; }
        if (safeHref(broken.new_url) && href !== broken.new_url) { n.attribs.href = broken.new_url; done(broken); }
      }
      for (const fix of f.external_links) {
        if (!urlsMatch(href, fix.link_url, baseUrl)) continue;
        if (fix.action_type === "remove" || fix.action_type === "remove_link") { replace(n, n.children); done(fix); break; }
        const tokens = new Set((n.attribs.rel || "").split(/\s+/).filter(Boolean));
        const before = [...tokens].join(" ");
        if (/^(nofollow|add_nofollow)$/.test(fix.action_type)) tokens.add("nofollow");
        if (/^(dofollow|remove_nofollow)$/.test(fix.action_type)) tokens.delete("nofollow");
        const after = [...tokens].join(" ");
        if (before !== after) { n.attribs.rel = after; done(fix); }
      }
    }
    for (const fix of f.alt_text) {
      if (!elements.some(n => n.name === "img" && imageMatches(n.attribs.src || "", fix.image_url, baseUrl))) miss(fix, "image target not found in rendered HTML");
    }
    const blocked = new Set(["a", "h1", "h2", "h3", "h4", "h5", "h6", "code", "pre", "script", "style", "button"]);
    const targets = new Set<string>();
    walk(doc, n => { if (isTag(n) && n.name === "a" && n.attribs.href) targets.add(n.attribs.href); });
    for (const fix of f.links) {
      const rel = new Set((fix.rel || "").split(/\s+/).filter(Boolean));
      if (fix.no_follow === true) rel.add("nofollow");
      if (fix.no_follow === false) rel.delete("nofollow");
      const desiredRel = [...rel].join(" ");
      if (fix.operation === "remove" || fix.operation === "set_rel") {
        const matches: Element[] = [];
        walk(doc, n => { if (isTag(n) && n.name === "a" && urlsMatch(n.attribs.href || "", fix.target_href || fix.target_url, baseUrl)) matches.push(n); });
        if (!matches.length) { miss(fix, "link target not found in rendered HTML"); continue; }
        let changed = false;
        for (const n of matches) {
          if (fix.operation === "remove") { replace(n, n.children); changed = true; }
          else if ((n.attribs.rel || "") !== desiredRel) { n.attribs.rel = desiredRel; changed = true; }
        }
        done(fix, changed);
        continue;
      }
      if (!fix.anchor_text || !safeHref(fix.target_url) || [...targets].some(t => urlsMatch(t, fix.target_url, baseUrl))) continue;
      const candidates: { container: Element; start: number; end: number; score: number }[] = [];
      walk(doc, n => {
        if (!isTag(n) || !/^(p|li)$/.test(n.name)) return;
        for (let parent = n.parent; parent; parent = parent.parent) if (isTag(parent) && blocked.has(parent.name)) return;
        let value = "";
        const collect = (node: Node, excluded: boolean) => {
          const skip = excluded || (isTag(node) && (blocked.has(node.name) || (node !== n && /^(p|li)$/.test(node.name))));
          if (node.type === "text") value += skip ? "\0".repeat(node.data.length) : node.data;
          else if ("children" in node) node.children.forEach(c => collect(c, skip));
        };
        collect(n, false);
        const context = normalizedText(fix.context || "");
        for (let at = value.toLowerCase().indexOf(fix.anchor_text.toLowerCase()); at >= 0; at = value.toLowerCase().indexOf(fix.anchor_text.toLowerCase(), at + fix.anchor_text.length)) {
          // Prefer the occurrence whose surrounding text contains the supplied context.
          const window = normalizedText(value.slice(Math.max(0, at - context.length), at + fix.anchor_text.length + context.length));
          const score = context && window.includes(context) ? 1 : 0;
          candidates.push({ container: n, start: at, end: at + fix.anchor_text.length, score });
        }
      });
      const candidate = candidates.find(c => c.score > 0) ?? candidates[0];
      if (!candidate) { miss(fix, "anchor text not found in eligible p/li text"); continue; }
      if (candidate && isTag(candidate.container)) {
        const { container, start, end } = candidate;
        let offset = 0;
        // Partition a DOM range, preserving inline markup even when the anchor
        // spans text nodes. Splitting ancestors avoids invalid crossed tags.
        const partition = (node: Node): Node[][] => {
          const bins: Node[][] = [[], [], []];
          if (node.type === "text") {
            const from = offset, to = offset + node.data.length;
            offset = to;
            const bounds = [[from, Math.min(to, start)], [Math.max(from, start), Math.min(to, end)], [Math.max(from, end), to]];
            bounds.forEach(([a, b], i) => { if (b > a) bins[i].push(...parseDocument(escape(node.data.slice(a - from, b - from))).children); });
          } else if (isTag(node)) {
            const children: Node[][] = [[], [], []];
            node.children.forEach(c => partition(c).forEach((part, i) => children[i].push(...part)));
            if (!node.children.length) bins[offset < start ? 0 : offset < end ? 1 : 2].push(node);
            children.forEach((part, i) => {
              if (!part.length) return;
              const clone = parseDocument(DomUtils.getOuterHTML(node)).children[0];
              if (clone && isTag(clone)) { clone.children = part; part.forEach(c => { c.parent = clone; }); bins[i].push(clone); }
            });
          } else bins[offset < start ? 0 : offset < end ? 1 : 2].push(node);
          return bins;
        };
        const bins: Node[][] = [[], [], []];
        container.children.forEach(c => partition(c).forEach((part, i) => bins[i].push(...part)));
        const anchor = parseDocument(`<a href="${escape(fix.target_url)}"${desiredRel ? ` rel="${escape(desiredRel)}"` : ""}></a>`).children[0];
        if (!isTag(anchor)) continue;
        anchor.children = bins[1];
        anchor.children.forEach(c => { c.parent = anchor; });
        container.children = [...bins[0], anchor, ...bins[2]];
        container.children.forEach((c, i, all) => { c.parent = container; c.prev = all[i - 1] ?? null; c.next = all[i + 1] ?? null; });
        targets.add(fix.target_url); done(fix);
      }
    }
    const unique = [...new Map(applied.map(f => [f.type + ":" + f.id, f])).values()];
    const output = modified ? DomUtils.getOuterHTML(doc) : html;
    if (options.debug) for (const bucket of Object.values(f)) for (const fix of bucket || []) if (!applied.includes(fix)) console.debug("[RMR] skipped", fix.type, fix.id, "no eligible match, unsafe destination, or already present");
    if (unique.length) { try { options.onApplied?.(unique); } catch { /* telemetry cannot break rendering */ } }
    const appliedIds = new Set(unique.map(f => f.id));
    const misses = [...new Map(skipped.filter(f => !appliedIds.has(f.id)).map(f => [f.id, f])).values()];
    if (misses.length) { try { options.onSkipped?.(misses); } catch { /* reporting cannot break rendering */ } }
    return output;
  } catch (error) { if (options.debug) console.debug("[RMR] HTML unchanged", error); return html; }
}
/** @deprecated Render links with applyContentFixes instead of visible suggestions. */
export function getLinkSuggestions(fixes: Partial<DofolloFixes> | null | undefined): LinkFix[] { return normalizeFixesShape(fixes).links; }
