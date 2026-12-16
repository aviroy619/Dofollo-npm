# RankMeRabbit for Next.js

The official Next.js integration for [**RankMeRabbit**](https://rankmerabbit.com/). Apply approved SEO fixes on the server, keep pages current with Next.js caching and signed webhooks, and report only the fixes that your application actually renders.

[![npm version](https://img.shields.io/npm/v/%40rankmerabbit%2Fnext?logo=npm)](https://www.npmjs.com/package/@rankmerabbit/next)
[![npm downloads](https://img.shields.io/npm/dm/%40rankmerabbit%2Fnext?logo=npm)](https://www.npmjs.com/package/@rankmerabbit/next)
[![license: MIT](https://img.shields.io/npm/l/%40rankmerabbit%2Fnext)](./package.json)

## Supported SEO features

- SEO titles, meta descriptions, canonical URLs, robots directives, and Open Graph metadata
- H1 replacements in React templates or trusted HTML
- JSON-LD structured data scoped to the current page
- Contextual internal links and orphan-page links
- Image alt text, including `next/image` URLs
- Broken-link replacement or removal
- External-link `nofollow`, `dofollow`, and removal operations
- Cached redirects from an application-managed redirect map
- Automatic pickup and delivery reporting for approved RankMeRabbit fixes
- Signed webhook revalidation for near-instant updates

## Installation

```bash
npm install @rankmerabbit/next
```

## Requirements

- Next.js 13 or later
- React 18 or later
- Node.js 18 or later
- A RankMeRabbit site ID and API key
- Server rendering: credentials and the SDK instance must not be exposed to Client Components

## Quick start

### 1. Add your server environment variables

Create or update `.env.local`:

```dotenv
RMR_SITE_ID=your-site-id-or-domain
RMR_API_KEY=your-site-api-key
RMR_WEBHOOK_SECRET=replace-with-a-random-secret-at-least-32-characters
```

Never prefix these values with `NEXT_PUBLIC_`.

### 2. Create one server-only SDK instance

```ts
// lib/rmr.ts
import 'server-only';
import { createRankMeRabbit } from '@rankmerabbit/next';

export const rmr = createRankMeRabbit();
```

Explicit options override environment variables:

```ts
export const rmr = createRankMeRabbit({
  siteId: 'your-site-id-or-domain',
  apiKey: process.env.RMR_API_KEY,
  apiUrl: 'https://api.rankmerabbit.com',
  revalidate: 3600,
  debug: false,
});
```

### 3. Apply metadata and page fixes

```tsx
// app/about/page.tsx
import type { Metadata } from 'next';
import { rmr } from '@/lib/rmr';

const path = '/about';

export function generateMetadata(): Promise<Metadata> {
  return rmr.withSeo(path, {
    title: 'About us',
    description: 'Learn more about our team.',
  });
}

export default async function AboutPage() {
  const seo = await rmr.getPageSeo(path);

  if (seo.h1) await rmr.markApplied(path, 'h1');

  return (
    <main>
      <h1>{seo.h1 ?? 'About us'}</h1>
      <rmr.RmrJsonLd path={path} />
      <rmr.RmrImage
        path={path}
        src="/images/team.jpg"
        alt="Our team"
        width={1200}
        height={800}
      />
    </main>
  );
}
```

Call `markApplied` only after choosing the RankMeRabbit H1 for rendering. Reading SEO data alone does not confirm that a fix was displayed.

### 4. Apply fixes to trusted HTML

```tsx
// app/blog/[slug]/page.tsx
import { rmr } from '@/lib/rmr';

export default async function BlogPost({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const path = `/blog/${encodeURIComponent(slug)}`;
  const html = await rmr.applyContentFixes(path, await loadTrustedArticleHTML(slug));

  return <article dangerouslySetInnerHTML={{ __html: html }} />;
}
```

`applyContentFixes` edits its HTML argument; it is not an HTML sanitizer. If the H1 lives outside that HTML, use `getPageSeo` and `markApplied` as shown above. Next.js 13 and 14 also permit synchronous route params; use the params shape for your installed Next.js version.

## Configuration

| Environment variable | Purpose | Legacy fallback |
| --- | --- | --- |
| `RMR_SITE_ID` | RankMeRabbit site ID or domain | `DOFOLLO_SITE_ID` |
| `RMR_API_KEY` | Server-side site API key | `DOFOLLO_API_KEY` |
| `RMR_WEBHOOK_SECRET` | Shared secret for signed revalidation requests | `DOFOLLO_WEBHOOK_SECRET` |

The API defaults to `https://api.rankmerabbit.com`. The SDK sends the site key in `X-RankMeRabbit-API-Key`. API failures fail open, leaving the application's original metadata and content intact. Enable `debug: true` for fix and delivery diagnostics; credentials are not logged.

## App Router

Use an explicit route path for every read and schema emission:

```tsx
// app/blog/[slug]/page.tsx
import type { Metadata } from 'next';
import { rmr } from '@/lib/rmr';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return rmr.withSeo(`/blog/${encodeURIComponent(slug)}`, {
    title: 'Blog',
    description: 'Our latest article',
    alternates: { languages: { en: '/en/blog' } },
    robots: { index: true, follow: true },
    openGraph: { siteName: 'Example' },
  });
}

export default async function BlogPage({ params }: Props) {
  const { slug } = await params;
  const path = `/blog/${encodeURIComponent(slug)}`;
  return <><rmr.RmrJsonLd path={path} />{/* Page content */}</>;
}
```

RankMeRabbit overrides only fields supplied by an approved fix. Canonical values merge into `alternates` without removing language alternates; Open Graph and object-form robots values merge with existing fields.

Layouts do not expose a reliable current pathname. Resolve the path from layout-owned params or emit JSON-LD in the leaf page:

```tsx
// app/blog/[slug]/layout.tsx
import { rmr } from '@/lib/rmr';

export default function Layout({ children, params }) {
  return <>
    <rmr.RmrLayoutJsonLd resolvePath={async () => `/blog/${encodeURIComponent((await params).slug)}`} />
    {children}
  </>;
}
```

## Pages Router

Load SEO data on the server and render its serializable metadata with `PagesSeoHead`:

```tsx
// pages/about.tsx
import type { GetServerSideProps, InferGetServerSidePropsType } from 'next';
import { PagesSeoHead } from '@rankmerabbit/next/pages';
import { rmr } from '@/lib/rmr';

export const getServerSideProps = (async () => {
  const path = '/about';
  const seo = await rmr.getServerSideSeo(path, {
    title: 'About us',
    description: 'Learn more about our team.',
  });
  if (seo.h1) await rmr.markApplied(path, 'h1');

  return { props: {
    metadata: JSON.parse(JSON.stringify(seo.metadata)),
    h1: seo.h1 ?? null,
  } };
}) satisfies GetServerSideProps;

export default function AboutPage({ metadata, h1 }: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return <>
    <PagesSeoHead metadata={metadata} />
    <main><h1>{h1 ?? 'About us'}</h1></main>
  </>;
}
```

For JSON-LD in the Pages Router, serialize `seo.schemas` into `<script type="application/ld+json">` tags on the server, escape `<` as `\u003c`, and confirm only the records you emit with `rmr.confirm(fixes)`.

## Applying supported fixes

### SEO metadata

`rmr.withSeo(path, fallbackMetadata)` applies supplied title, description, canonical, robots, and Open Graph values while preserving application-owned fallback fields. It also confirms only the metadata fixes it emits.

### Structured data

`rmr.RmrJsonLd({ path })` emits escaped JSON-LD for the matching page and confirms those schema records. Use `RmrLayoutJsonLd` only when the layout can resolve an explicit path.

### Contextual internal links and HTML fixes

`rmr.applyContentFixes(path, html)` can apply:

- H1 text changes
- image alt text
- broken-link replacements and removals
- contextual internal and orphan-page links
- external-link removal and `rel` changes

Contextual links are inserted into eligible paragraph and list-item text while preserving inline markup. Existing anchors, headings, `code`, `pre`, `script`, `style`, and `button` elements are excluded. Each target is inserted at most once.

Only a complete rendered HTML scan can establish that an H1, image, or anchor target is missing. Pass all relevant page HTML when you want missing-target reporting; do not use a partial fragment to assess the whole page.

### Images

Use the server component wrapper when an image is rendered outside an HTML string:

```tsx
<rmr.RmrImage path="/about" src="/images/team.jpg" alt="Our team" width={1200} height={800} />
```

It preserves `next/image` behavior, applies a matching approved alt-text fix, and confirms only that image's fix.

### Redirects

Middleware never fetches fixes or reports delivery. Supply a redirect map maintained by your deployment or edge-configuration workflow:

```ts
// middleware.ts
import { createRedirectMiddleware } from '@rankmerabbit/next/middleware';

const redirects = { '/old-page': '/new-page' };
export default createRedirectMiddleware(redirects);

export const config = {
  matcher: ['/((?!api(?:/|$)|_next(?:/|$)|static(?:/|$)|.*\\.[^/]+$).*)'],
};
```

`rmr.redirectFor(path)` reads the latest in-process server snapshot only. It performs no network request, and a separate middleware runtime does not share that process cache.

## API reference

### `createRankMeRabbit(options?)`

Creates the server-only integration. Options include `siteId`, `apiKey`, `apiUrl`, `revalidate`, `debug`, a custom `fetcher`, and `onUnauthorized`.

| Factory member | Description |
| --- | --- |
| `getPageSeo(path)` | Returns `{ h1, h1Fix, metadata, schemas, fixes }` without confirming a read. |
| `markApplied(path, 'h1')` | Confirms the H1 selected by the preceding page read after your template renders it. |
| `withSeo(path, metadata?)` | Merges and confirms emitted Next.js metadata fixes. |
| `RmrJsonLd({ path })` | Emits and confirms page-scoped JSON-LD. |
| `RmrLayoutJsonLd({ resolvePath })` | Resolves a layout-owned path and emits that page's JSON-LD. |
| `applyContentFixes(path, html)` | Applies supported fixes to trusted HTML and reports rendered or missing targets. |
| `RmrImage({ path, ...imageProps })` | Wraps `next/image` and applies matching alt text. |
| `redirectFor(path)` | Reads a redirect from the latest in-process snapshot without I/O. |
| `confirm(fixes)` | Explicitly queues exact fix IDs emitted by a custom template. |
| `getServerSideSeo(path, metadata?)` | Loads SEO data for a Pages Router server function. |

### Other exports

| Export | Import path | Description |
| --- | --- | --- |
| `PagesSeoHead` | `@rankmerabbit/next/pages` | Synchronous Pages Router metadata renderer. |
| `createRedirectMiddleware` | `@rankmerabbit/next/middleware` | Redirect middleware backed by a caller-supplied map. |
| `createRevalidateRoute` | `@rankmerabbit/next` | App Router handler for signed cache revalidation. |
| `verifyWebhookSignature` | `@rankmerabbit/next` | Verifies an exact raw webhook body and signature. |
| `mergeMetadata` | `@rankmerabbit/next` | Merges supplied RankMeRabbit values into Next.js metadata. |

Approved fixes are read from both the published and pending feeds. Results use the `rmr-fixes` Next.js cache tag, the configured revalidation interval, pagination, and endpoint-specific ETag validators. Duplicate IDs are emitted once, and an unavailable feed does not discard usable fixes from the other feed.

Delivery reports are best-effort and batched. Only fixes actually emitted by metadata, JSON-LD, image, H1, or HTML rendering paths are confirmed; reads and middleware never confirm fixes.

## Webhooks and cache revalidation

Create a Node.js App Router endpoint:

```ts
// app/api/rmr/revalidate/route.ts
import { createRevalidateRoute } from '@rankmerabbit/next';

export const runtime = 'nodejs';
export const POST = createRevalidateRoute();
```

Register its public HTTPS URL with the RankMeRabbit API:

```bash
curl --request POST \
  --url "https://api.rankmerabbit.com/api/public/v1/sites/YOUR_SITE_ID/webhook" \
  --header "Content-Type: application/json" \
  --header "X-RankMeRabbit-API-Key: YOUR_SITE_API_KEY" \
  --data '{
    "webhook_url": "https://example.com/api/rmr/revalidate",
    "secret": "YOUR_RANDOM_SECRET_AT_LEAST_32_CHARACTERS"
  }'
```

Set the same secret as `RMR_WEBHOOK_SECRET`. RankMeRabbit signs the exact request body with HMAC-SHA256 in `X-RMR-Signature`. The route enforces a five-minute timestamp window, expires the `rmr-fixes` tag, and revalidates every supplied path. Invalid signatures return `401`; invalid payloads return `400`; revalidation failures return `503` so the sender can retry.

For a Pages API route, disable body parsing, pass the exact raw body to `verifyWebhookSignature`, and call `res.revalidate(path)` for each validated path.

## Migrating from `@dofollo/nextjs`

1. Replace the package and imports:

   ```bash
   npm uninstall @dofollo/nextjs
   npm install @rankmerabbit/next
   ```

2. Replace `DofolloClient` setup with `createRankMeRabbit()`.
3. Prefer `RMR_SITE_ID`, `RMR_API_KEY`, and `RMR_WEBHOOK_SECRET`. The corresponding `DOFOLLO_*` variables remain supported as fallbacks.
4. Replace retired `https://api.dofollo.ai` overrides with `https://api.rankmerabbit.com`.
5. Move content rendering to `rmr.applyContentFixes(path, html)` and metadata to `rmr.withSeo(path, metadata)`.
6. Use a caller-maintained map with `createRedirectMiddleware`; middleware no longer fetches from the API.

The deprecated v1 runtime exports remain available for compatibility: `DofolloClient`, `DofolloFixes`, `DofolloHead`, `getDofolloHeadData`, `getDofolloMetadata`, `DofolloSchema`, `createDofolloRedirectMiddleware`, `resolveDofolloRedirect`, and the original utilities and types. Legacy `cacheTtl` maps to `revalidate`.

For pending-delivery details, dynamic layouts, Payload Lexical content, and lower-level integration behavior, see the [Next.js integration guide](docs/nextjs-integration.md).

## Support

- [RankMeRabbit official website](https://rankmerabbit.com/)
- [RankMeRabbit support](https://rankmerabbit.com/support)
- [npm package](https://www.npmjs.com/package/@rankmerabbit/next)

## License

[MIT](./package.json)
