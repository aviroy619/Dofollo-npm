# Next.js integration

Create a server-only `rmr` instance as shown in the [README](../README.md). Server environment: `RMR_SITE_ID`, `RMR_API_KEY`, `RMR_WEBHOOK_SECRET`; `DOFOLLO_*` are fallbacks. The API defaults to `https://api.rankmerabbit.com` and accepts public, plugin, or legacy canonical site keys under `X-RankMeRabbit-API-Key` (legacy `X-Dofollo-API-Key` remains accepted).

## App Router

Use an explicit route path for every read and schema emission:

```tsx
import type { Metadata } from 'next';
import { rmr } from '@/lib/rmr';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return rmr.withSeo(`/blog/${encodeURIComponent(slug)}`, {
    title: 'Blog', description: 'Our latest article',
    alternates: { languages: { en: '/en/blog' } },
    robots: { index: true, follow: true },
    openGraph: { siteName: 'Example' },
  });
}
```

Use the params shape appropriate for your Next version (Next 13/14 also permits synchronous params). RMR overrides only fields present in a fix. Canonical merges into `alternates` without dropping language alternates; Open Graph and object-form robots merge with existing fields.

```tsx
export default async function BlogPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const path = `/blog/${encodeURIComponent(slug)}`;
  const seo = await rmr.getPageSeo(path);
  const html = await rmr.applyContentFixes(path, await loadTrustedArticleHTML(slug));
  if (seo.h1) await rmr.markApplied(path, 'h1');
  return <>
    <h1>{seo.h1 ?? 'Article'}</h1>
    <rmr.RmrJsonLd path={path} />
    <article dangerouslySetInnerHTML={{ __html: html }} />
  </>;
}
```

The HTML helper edits only its HTML argument; React headings outside that string must use `seo.h1`. If your HTML already includes its H1, render the corrected HTML and omit a second heading. Reading SEO data alone never confirms the H1.

## Approved fixes and delivery (2.1.0)

Fixes approved in the RankMeRabbit console are picked up automatically; the package confirms delivery so they show as published.

Every server read combines the published aggregate with every page of
`GET /api/public/v1/sites/:site_id/fixes/pending?limit=100&offset=N`. Both use the
same tagged Next cache and per-endpoint ETag/304 validators. IDs are deduplicated
across all pages/feeds, with published fields winning duplicate IDs. Newly
approved IDs are considered before older published IDs when choosing a title/H1.
An unavailable feed fails open without discarding usable fixes from the other.

Pending mapping follows the Go public bulk service:

| Pending field/type | Renderer field/behavior |
| --- | --- |
| `title.new_value` | `new_title` |
| `h1.new_value` | `new_h1`; omitted `current_h1` stays unknown/empty, so HTML requires exactly one H1 unless current text was supplied |
| `alt_text.image_src`, `new_value` | `image_url`, `new_alt`; indexed child ID preserved |
| `schema.schema_markup` | JSON-LD object; duplicate published/pending schema IDs emitted once |
| `link` / `internal_link` / `orphan_link` | Internal-link renderer; `link` confirms as `internal_link`, while `orphan_link` keeps its delivery type |
| `new_value`, `target_href`, `anchor_text`, `context` | Target URL, existing href for link operations, anchor text and occurrence selection |
| `operation`, `rel`, `no_follow` | `insert`, `remove`, `set_rel`; desired link attributes retained |
| `broken_link.broken_url`, `new_value`, `action_type`, `element_type` | Broken URL, replacement URL, action and target metadata |
| `id`, `status`, `page_url` | Original delivery identity, known applied-state suppression and normalized page scoping |

The pending service does not normally send `current_title`, `current_h1`, or
`current_alt`; these are not inferred. If supplied, they are preserved. Optional
`quality_tier` / `donor_applied_link_count` are scoring telemetry and do not affect
rendering. Unknown types, unsupported operations and malformed/missing required
fields are omitted with a debug reason, without inventing confirmations or skips.

Reads and middleware never report delivery. `withSeo`, `RmrJsonLd`, matching
`RmrImage`, and successful HTML application enqueue only their emitted fix IDs.
The applied body is exactly `{fixes:[{id,type}]}`. For a React H1 template:

```tsx
const seo = await rmr.getPageSeo(path);
if (seo.h1) await rmr.markApplied(path, 'h1');
return <h1>{seo.h1 ?? 'Fallback'}</h1>;
```

Call `markApplied` only after choosing the RMR value for rendering. It reuses
the preceding page read instead of fetching a possibly newer fix to confirm.
`rmr.confirm([seo.h1Fix])` remains the explicit exact-ID alternative.

Only a rendered page's HTML scan can report absent H1/image/anchor targets.
`/fixes/skipped` receives `{fixes:[{id,type,reason}]}`, debounced ten seconds and
attempted once per ID/process. A queued skip is cancelled if that ID is applied
elsewhere in the render. Reading another page, metadata-only rendering, unsafe
targets, superseded fixes, and unrelated individual image components do not prove
a missing page target and never trigger a skip. Use the complete HTML for the
targets assessed; when the H1 is outside the body HTML, explicitly mark the H1
render before the debounce expires. Applied and skipped batches are best-effort
and can be interrupted by process termination or serverless suspension.

With `debug: true`, acknowledged pending deliveries log
`pending fix <id> applied+confirmed`; acknowledged misses log
`pending fix <id> skipped: <reason>`.

Layouts have no reliable built-in current pathname. Resolve it from parameters your layout owns, or render JSON-LD in the leaf page:

```tsx
// app/blog/[slug]/layout.tsx
export default async function Layout({ children, params }) {
  return <>
    <rmr.RmrLayoutJsonLd resolvePath={async () => `/blog/${encodeURIComponent((await params).slug)}`} />
    {children}
  </>;
}
```

Use only one JSON-LD helper for the same path. A root layout that does not know the leaf route should leave page JSON-LD to that page. Do not accept a public, unvalidated pathname header as route identity.

## Payload Lexical

Render Lexical to HTML first, then apply content fixes on the server. This keeps Payload's editor state unchanged. The Payload HTML converter and configuration belong to your application; use its installed version's converter API.

```tsx
// renderPayloadLexicalToHTML is your application's configured Lexical converter.
const rawHTML = await renderPayloadLexicalToHTML(post.content);
const html = await rmr.applyContentFixes(`/blog/${post.slug}`, rawHTML);
return <article dangerouslySetInnerHTML={{ __html: html }} />;
```

Do not pass Lexical JSON to `applyContentFixes`, and do not display suggested-link lists to visitors. The helper inserts eligible anchors into paragraph/list text, preserves inline formatting, and skips protected elements. The helper is not a sanitizer.

## Images

```tsx
<rmr.RmrImage path="/about" src="/images/team.jpg" alt="Team" width={1200} height={800} />
```

This is an async Server Component around `next/image`. Client Components should receive resolved alt text from the server rather than credentials. HTML processing also recognizes `/_next/image?url=...`. Exact underlying URLs take precedence over filename fallback; duplicated filenames in your media library can be ambiguous, so retain original media URLs where possible.

## Revalidation webhook

```ts
// app/api/rmr/revalidate/route.ts
import { createRevalidateRoute } from '@rankmerabbit/next';
export const runtime = 'nodejs';
export const POST = createRevalidateRoute({ secret: process.env.RMR_WEBHOOK_SECRET });
```

Register `{webhook_url, secret}` using `POST /api/public/v1/sites/:site_id/webhook`. Use a randomly generated secret of at least 32 characters on both sides. Omitting `secret` preserves an existing registration's signing secret; old registrations without one remain registered but cannot receive signed connector notifications until configured.

Contract: raw JSON `{paths: ['/page'], version: '<content hash>'}`, header `X-RMR-Signature: t=<Unix seconds>,v1=<hex HMAC-SHA256>`. Signed input is `<timestamp>.<raw body>`; verification is constant-time and permits at most five minutes of clock skew. Invalid signatures return 401, invalid payloads 400, revalidation failures 503 so the backend retries. Successful callbacks expire `rmr-fixes` and call `revalidatePath` for each path. Version identifies a snapshot, not a numeric sequence; retries may repeat it.

Successful modern site mutations wake the backend observer immediately. A two-second scan of registered sites' public projection catches async/legacy writes, dropped wakeups and restarts. The observer compares with the last successfully delivered snapshot and includes paths removed by reverts/deletes. Failures retry with exponential backoff capped at 512 seconds, fresh timestamp/signature on every attempt, and persisted delivery logs. Delivery is at-least-once; background workers must be enabled. Existing legacy ENPL query-secret and generic `X-Dofollo-Secret` delivery are separate and unchanged.

The route passes `{expire: 0}` to `revalidateTag` for blocking refresh on the next read, following the [Next.js webhook revalidation contract](https://nextjs.org/docs/app/api-reference/functions/revalidateTag). Older Next versions ignore the extra argument and use their original immediate-expiration behavior.

## Middleware matcher and cached redirects

```ts
import { createRedirectMiddleware } from '@rankmerabbit/next/middleware';
import redirects from './redirects.json'; // maintained outside request middleware
export default createRedirectMiddleware(redirects);
export const config = {
  matcher: ['/((?!api(?:/|$)|_next(?:/|$)|static(?:/|$)|.*\\.[^/]+$).*)'],
};
```

The map is `{sourcePathOrURL: destinationPathOrURL}`. Refresh it through your deployment or edge configuration workflow when fixes change. Middleware does not fetch site fixes, emit a heartbeat, or confirm fixes. `redirectFor(path)` similarly reads the factory's latest process snapshot and returns `null` until a server read populates it; middleware isolates do not share this snapshot. Meaningful query parameters remain significant.

## Pages Router

```tsx
import { PagesSeoHead } from '@rankmerabbit/next/pages';

export async function getServerSideProps(context) {
  // Keep the credential-bearing factory inside server code.
  const { rmr } = await import('../lib/rmr');
  const path = context.resolvedUrl;
  const seo = await rmr.getServerSideSeo(path, { title: 'Application title' });
  const html = await rmr.applyContentFixes(path, await loadTrustedHTML(path));
  if (seo.h1) await rmr.markApplied(path, 'h1');
  return { props: { metadata: seo.metadata, h1: seo.h1 ?? 'Application heading', html } };
}
export default function Page({ metadata, h1, html }) {
  return <><PagesSeoHead metadata={metadata} /><h1>{h1}</h1><article dangerouslySetInnerHTML={{ __html: html }} /></>;
}
```

Pass serializable metadata to Pages Router props (convert application-owned `URL` objects to strings). `PagesSeoHead` is synchronous. For JSON-LD in Pages Router, serialize `seo.schemas` into script tags with `<` escaped to `\\u003c`, confirming only emitted records in server code. Async App Router components should not be mounted in a Pages Router client tree. A Pages API webhook can use `verifyWebhookSignature` with its exact raw request body, then `res.revalidate(path)`; disable its body parser so verification uses the original bytes.

## Migrating from @dofollo/nextjs

The old package's v2 alias re-exports the new package. All v1 runtime/type exports remain available with deprecation guidance. Change imports first, then migrate to the factory. `DofolloSchema` now requires a usable `pageUrl` at runtime; no path means no output. `getFixes` and `getFixesForPage` no longer imply application. `DofolloFixes` and the new HTML helper confirm only modifications; custom templates explicitly confirm emitted values. The old redirect middleware now uses only a cached snapshot and performs no fetches. `cacheTtl` maps to `revalidate` for old clients.

The Go API has dedicated fixes for title/H1/schema/links/alt/broken/external links. Crawled pages contain descriptions, canonical and OG data, but no dedicated fix records for those types were found. The package can merge them if those fix buckets are later supplied; it does not treat crawl data as published fixes.

## Release preparation still required

No installs, builds, tests, formatters, commits, pushes or publishing were run for the 2.1.0 change. Root lockfile version metadata was patched without changing dependencies; `dist` was not regenerated. Build and validate release artifacts through an authorized workflow before publishing `@rankmerabbit/next@2.1.0` and its alias from `compat/dofollo-nextjs`. Set registry deprecation separately. Specifications include `tests/pending.test.ts` alongside the existing connector and middleware tests.
