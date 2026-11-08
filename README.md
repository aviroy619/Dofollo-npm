# @rankmerabbit/next · 2.1.0

Server-side SEO fixes for Next.js App Router, with Pages Router helpers and deprecated v1 exports. Requires Next.js 13+, React 18+, Node 18+. `htmlparser2` is the only direct runtime dependency; Next and React are peers.

Fixes approved in the RankMeRabbit console are picked up automatically; the package confirms delivery so they show as published.

```ts
// lib/rmr.ts — server code only
import { createRankMeRabbit } from '@rankmerabbit/next';
export const rmr = createRankMeRabbit();
```

Set `RMR_SITE_ID`, `RMR_API_KEY`, and `RMR_WEBHOOK_SECRET` on the server. The corresponding `DOFOLLO_*` variables remain fallbacks. Never use `NEXT_PUBLIC_*` for keys. Explicit options override environment values:

```ts
createRankMeRabbit({ siteId: 'your-site-id-or-domain', apiKey: 'your-site-key',
  apiUrl: 'https://api.rankmerabbit.com', revalidate: 3600, debug: false });
```

The client sends `X-RankMeRabbit-API-Key`. API failures leave existing content and metadata intact. `debug: true` reports applied/skipped HTML fixes and API failures without printing credentials.

```tsx
// app/about/page.tsx
import { rmr } from '@/lib/rmr';
export const generateMetadata = () => rmr.withSeo('/about', {
  title: 'About us', description: 'Our story',
  openGraph: { siteName: 'Example' },
});

export default async function About() {
  const seo = await rmr.getPageSeo('/about');
  // Confirm only when this template actually emits the replacement.
  if (seo.h1) await rmr.markApplied('/about', 'h1');
  return <>
    <h1>{seo.h1 ?? 'About us'}</h1>
    <rmr.RmrJsonLd path="/about" />
    <rmr.RmrImage path="/about" src="/team.jpg" alt="Our team" width={800} height={500} />
  </>;
}
```

Factory methods:

| Method | Behavior |
| --- | --- |
| `getPageSeo(path)` | Reads `{h1, h1Fix, metadata, schemas, fixes}`; never confirms a read |
| `markApplied(path, 'h1')` | Confirms the H1 selected by a previous `getPageSeo(path)` read, after your template uses it; no refetch |
| `withSeo(path, metadata)` | Merges title, description, canonical, robots, Open Graph; confirms supplied metadata fixes |
| `RmrJsonLd({path})` | Emits only this page's escaped JSON-LD; requires a path |
| `RmrLayoutJsonLd({resolvePath})` | Resolves a path supplied by your layout and emits that page's JSON-LD |
| `applyContentFixes(path, html)` | Edits trusted page HTML, confirms rendered fixes and reports missing H1/image/anchor targets |
| `RmrImage({path, ...imageProps})` | Server wrapper around `next/image`, applying matching alt text |
| `redirectFor(path)` | Reads the last in-process redirect snapshot; performs no I/O |
| `confirm(fixes)` | Enqueues IDs actually used in custom templates; fire-and-forget |
| `getServerSideSeo(path, metadata)` | Pages Router data helper; use with `PagesSeoHead` |

Paths or absolute URLs are accepted. Matching forces HTTPS, lowercases the host, strips `www`, removes trailing slashes except root, hashes, `utm_*`, `gclid`, and `fbclid`. Meaningful queries and path case remain significant. Relative paths match the page portion of a site-scoped absolute URL.

HTML fixes support H1 (matching old text, or a sole H1 fallback), alt text (including decoded `/_next/image?url=…` and filename fallback), broken links (replace/remove), internal links, and external links (remove/nofollow/dofollow). Internal links use contextual text in `p`/`li`, preserve inline markup, exclude `a`, headings, `code`, `pre`, `script`, `style`, and `button`, and insert at most once per target. HTML must already be trusted/sanitized by your application.

`getFixes()` reads both `/fixes` and `/fixes/pending?limit=100&offset=N`, paging until a short page. Both feeds use `rmr-fixes` tags, the configured `revalidate`, and endpoint-specific ETag/304 handling. Duplicate IDs are emitted once and published field values win. New pending IDs take precedence over older published IDs when selecting a title/H1 for the same page. A failed feed does not discard the other feed's usable fixes.

`getFixes()` never confirms all site fixes. Renderer confirmations are deduplicated across client instances per site/API credential and process, and batched at 50 IDs or 10 seconds. Only rendered metadata, selected H1s, matching image alt text, inserted/updated links, and emitted JSON-LD are confirmed. A matching H1/image whose replacement value is already present is also eligible; known applied records are not posted again. For exact snapshot control in a custom template, `rmr.confirm([seo.h1Fix])` remains available.

The HTML helper reports skips only for page-scoped H1/image/anchor targets missing from its rendered HTML. Skips use `{fixes:[{id,type,reason}]}`, debounce for ten seconds, and are attempted at most once per ID/process, including failures. An applied report cancels a pending skip for that ID. When rendering body HTML and an H1 separately, call `markApplied(path, 'h1')` after using `seo.h1` so the body scan's missing-H1 report is cancelled. Pass the complete HTML for the targets being assessed; a single image component or SEO read cannot establish that another image/heading is absent from the page and does not report skips.

Delivery reports are fire-and-forget; process termination/serverless suspension can interrupt a pending batch. Middleware never reports application or skips. Debug acknowledgments read `pending fix <id> applied+confirmed` or `pending fix <id> skipped: <reason>`.

## Instant updates

```ts
// app/api/rmr/revalidate/route.ts
import { createRevalidateRoute } from '@rankmerabbit/next';
export const runtime = 'nodejs';
export const POST = createRevalidateRoute();
```

Register your HTTPS URL through the existing `POST /api/public/v1/sites/:site_id/webhook`, using a site-key header and JSON `{ "webhook_url": "https://your-site/api/rmr/revalidate", "secret": "your-shared-secret-at-least-32-characters" }`. Set that same secret in `RMR_WEBHOOK_SECRET`.

The API posts `{paths: string[], version: string}` with `X-RMR-Signature: t=<unix-seconds>,v1=<hex>`, where the signature is HMAC-SHA256 of `<timestamp>.<exact raw body>`. The route verifies the signature with a five-minute tolerance, expires the `rmr-fixes` fetch tag, and revalidates each path. Retries are safe. Successful site mutations wake the backend observer immediately; a two-second scan catches async/legacy writes and missed signals, including reverted/deleted fixes. Delivery state and retries persist across restarts.

Fetches use `next: {tags: ['rmr-fixes'], revalidate}` without an independent TTL cache that could hide webhook invalidations. The connector sends one heartbeat per site/credential/process on its first read.

## Middleware

Use a cached redirect map maintained outside middleware (for example, a deployment snapshot or an edge configuration snapshot). A separate middleware runtime does not share the server's process cache. No backend fetch, heartbeat, or confirmation runs in middleware.

```ts
// middleware.ts
import { createRedirectMiddleware } from '@rankmerabbit/next/middleware';
const redirects = { '/old-page': '/new-page' }; // your cached map
export default createRedirectMiddleware(redirects);
export const config = {
  matcher: ['/((?!api(?:/|$)|_next(?:/|$)|static(?:/|$)|.*\\.[^/]+$).*)'],
};
```

The matcher excludes API routes, Next assets, static directories, and files with extensions. Regenerate your cached map when fixes change. Redirects reject unsafe URLs and self-loops.

## Migrating from @dofollo/nextjs

Change imports to `@rankmerabbit/next`, use the factory, and rename environment variables to `RMR_*` when convenient. `DOFOLLO_*` still works. All original runtime exports remain: `DofolloClient`, `DofolloFixes`, `DofolloHead`, `getDofolloHeadData`, `getDofolloMetadata`, `DofolloSchema`, `createDofolloRedirectMiddleware`, `resolveDofolloRedirect`, `createEmptyFixes`, `normalizeFixesShape`, `applyContentFixes`, `getLinkSuggestions`, `normalizeUrl`, and their types.

The deprecated alias source is in `compat/dofollo-nextjs`; it re-exports v2, including the middleware subpath. Publish it separately after the new package, then set the registry's deprecation message. No registry changes are made by this source patch.

Behavior corrections: schema without `pageUrl` emits nothing; reads never confirm application; the legacy redirect middleware uses only an existing cached snapshot; internal link suggestions should be applied to HTML instead of displayed to visitors. Existing `DofolloClient({siteId, apiKey, cacheTtl})` options remain accepted. Replace retired `api.dofollo.ai` overrides with `https://api.rankmerabbit.com`.

See [the integration guide](docs/nextjs-integration.md) for Payload Lexical, dynamic layouts and Pages Router.

## Source verification

Vitest specifications are in `tests/connector.test.ts`, `tests/pending.test.ts`, and `tests/middleware.test.ts`. No installs, builds, tests, or formatters were run for this change. Root lockfile version metadata was patched without changing dependencies; `dist/` was not regenerated. Prepare and validate distribution artifacts before publishing either package. The Go models currently have no dedicated description/canonical/Open Graph fix records, so those metadata fields merge when present in a future response but are not invented from crawled page metadata.
