import Head from "next/head";
import type { Metadata } from "next";

const titleText = (title: unknown): string | undefined => {
  if (typeof title === "string") return title;
  if (title && typeof title === "object") { const t = title as { absolute?: string; default?: string }; return t.absolute ?? t.default; }
};

function robotsText(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return;
  return Object.entries(value).flatMap(([key, v]) => {
    if (key === "googleBot" || v === undefined || v === null) return [];
    if (key === "index" || key === "follow") return [v ? key : `no${key}`];
    if (typeof v === "boolean") return v ? [key] : [];
    return [`${key}:${Array.isArray(v) ? v.join(",") : v}`];
  }).join(", ");
}

/** Synchronous Pages Router renderer; pass data from getServerSideSeo(). */
export function PagesSeoHead({ metadata }: { metadata: Metadata }) {
  const title = titleText(metadata.title);
  const canonical = metadata.alternates?.canonical;
  const canonicalText = canonical && typeof canonical === "object" && "url" in canonical ? String(canonical.url) : canonical ? String(canonical) : undefined;
  const og = metadata.openGraph as { title?: unknown; description?: string; url?: string | URL; siteName?: string; type?: string; images?: unknown } | undefined;
  const robots = robotsText(metadata.robots);
  const googleBot = metadata.robots && typeof metadata.robots === "object" ? robotsText(metadata.robots.googleBot) : undefined;
  const images = og?.images ? Array.isArray(og.images) ? og.images : [og.images] : [];
  return <Head>
    {title && <title>{title}</title>}
    {metadata.description && <meta name="description" content={metadata.description} />}
    {canonicalText && <link rel="canonical" href={canonicalText} />}
    {robots && <meta name="robots" content={robots} />}
    {googleBot && <meta name="googlebot" content={googleBot} />}
    {titleText(og?.title) && <meta property="og:title" content={titleText(og?.title)} />}
    {og?.description && <meta property="og:description" content={og.description} />}
    {og?.url && <meta property="og:url" content={String(og.url)} />}
    {og?.siteName && <meta property="og:site_name" content={og.siteName} />}
    {og?.type && <meta property="og:type" content={og.type} />}
    {images.map((image, index) => <meta key={`og-image-${index}`} property="og:image" content={typeof image === "object" && image && "url" in image ? String(image.url) : String(image)} />)}
  </Head>;
}
