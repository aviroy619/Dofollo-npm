# Integrating Dofollo with Next.js

This guide shows how to connect `@dofollo/nextjs` to a Next.js App Router project so approved SEO fixes can be applied during server rendering.

## 1. Install

```bash
npm install @dofollo/nextjs
```

## 2. Create the client

Create `lib/dofollo.ts`:

```ts
import { DofolloClient } from '@dofollo/nextjs'

export const dofollo = new DofolloClient({
  siteId: process.env.DOFOLLO_SITE_ID!,
  apiKey: process.env.DOFOLLO_API_KEY!,
  apiUrl: 'https://api.dofollo.ai',
})
```

## 3. Add to `.env.local`

```env
DOFOLLO_API_KEY=dflo_your_key_here
DOFOLLO_SITE_ID=yoursite.com
```

## 4. Apply fixes to page content

In any page that renders HTML content such as blogs or articles, use `DofolloFixes`:

```tsx
import { DofolloFixes } from '@dofollo/nextjs'
import { dofollo } from '@/lib/dofollo'

export default async function Page({
  params,
}: {
  params: { slug: string }
}) {
  const pathname = `/blog/${params.slug}`
  const contentHtml = '<h1>Example article</h1><p>...</p>'

  return (
    <DofolloFixes
      client={dofollo}
      pageUrl={`https://yoursite.com${pathname}`}
      html={contentHtml}
    />
  )
}
```

## 5. Apply title fixes in `generateMetadata`

Use `getDofolloMetadata` inside `generateMetadata` to apply title fixes. The current helper returns title metadata, so keep any description values in your own metadata object.

```ts
import { getDofolloMetadata } from '@dofollo/nextjs'
import { dofollo } from '@/lib/dofollo'

export async function generateMetadata({
  params,
}: {
  params: { slug: string }
}) {
  const pageUrl = `https://yoursite.com/blog/${params.slug}`
  const dofolloMetadata = await getDofolloMetadata({
    client: dofollo,
    pageUrl,
    fallbackTitle: 'Default Title',
  })

  return {
    ...dofolloMetadata,
    description: 'Default description',
  }
}
```

## 6. Get your API key

Go to `console.dofollo.ai`, open your site, then go to **Settings** and copy the `dflo_...` API key.

## How It Works

- On each page render, Dofollo fetches approved fixes from `api.dofollo.ai`.
- Fixes are applied server-side before HTML is sent to the browser.
- Search engines receive the fixed content immediately with no client-side JavaScript required.
- Applied fixes are reported back automatically after they are used.

## Supported Fix Types

- Alt text fixes
- H1 fixes
- Page title fixes
- Broken link replacements
- Internal link suggestions

`DofolloFixes` applies HTML-safe fixes directly to rendered content. Title fixes are applied through `generateMetadata`, and internal links are exposed as suggestions for you to place in the template where they fit best.

## Requirements

- Next.js 13+ with App Router
- Node.js 18+
