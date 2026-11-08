export interface SchemaFix extends Fix {
  id: string;
  type: string;
  page_url: string;
  schema_markup: Record<string, unknown>;
  published_at: string;
}

export interface TitleFix extends Fix {
  id: string;
  type: string;
  page_url: string;
  current_title: string;
  new_title: string;
  published_at: string;
}

export interface H1Fix extends Fix {
  id: string;
  type: string;
  page_url: string;
  current_h1: string;
  new_h1: string;
  published_at: string;
}

export interface LinkFix extends Fix {
  operation?: string;
  target_href?: string;
  rel?: string;
  no_follow?: boolean;
  id: string;
  type: string;
  page_url: string;
  anchor_text: string;
  target_url: string;
  context: string;
  published_at: string;
}

export interface AltTextFix extends Fix {
  id: string;
  type: string;
  page_url: string;
  image_url: string;
  current_alt: string;
  new_alt: string;
  published_at: string;
}

export interface BrokenLinkFix extends Fix {
  action_type?: string;
  element_type?: string;
  id: string;
  type: string;
  page_url: string;
  broken_url: string;
  new_url: string;
  anchor_text: string;
  published_at: string;
}

export interface ExternalLinkFix extends Fix {
  page_url: string;
  link_url: string;
  action_type: string;
}
export interface MetadataFix extends Fix {
  page_url: string;
  new_description?: string;
  new_canonical?: string;
  robots?: import("next").Metadata["robots"];
  openGraph?: import("next").Metadata["openGraph"];
}
/** @deprecated Use the data returned by getPageSeo(path). */
export interface DofolloFixes {
  external_links: ExternalLinkFix[];
  meta_description?: MetadataFix[];
  canonical?: MetadataFix[];
  og?: MetadataFix[];
  schema: SchemaFix[];
  titles: TitleFix[];
  h1: H1Fix[];
  links: LinkFix[];
  alt_text: AltTextFix[];
  broken_links: BrokenLinkFix[];
}

/** @deprecated The client accepts either the API envelope or a bare payload. */
export interface DofolloApiPayload {
  site_id: string;
  generated_at: string;
  fixes: DofolloFixes;
  total?: number;
}

export interface Fix {
  id: string;
  type: string;
  source?: "pending" | "published";
  pending_delivery?: boolean;
  status?: string;
  applied_at?: string;
}

export interface SkippedFix extends Fix { reason: string; }

/** @deprecated Use factory helpers instead of decoding API responses. */
export interface DofolloApiResponse<T> {
  success: boolean;
  data?: T;
}

export type GenericFix = SchemaFix | TitleFix | H1Fix | LinkFix | AltTextFix | BrokenLinkFix | ExternalLinkFix | MetadataFix;

/** @deprecated Use getPageSeo(path). */
export interface DofolloSiteFixes {
  siteId: string;
  generatedAt: string;
  fixes: DofolloFixes;
}

/** @deprecated Use RankMeRabbitOptions. */
export interface DofolloClientOptions {
  siteId: string;
  apiKey: string;
  apiUrl?: string;
  cacheTtl?: number;
  fetcher?: typeof fetch;
  onUnauthorized?: () => void;
  revalidate?: number;
  debug?: boolean;
}

/** @deprecated v2 uses Next's tagged fetch cache. */
export interface DofolloCacheEntry<T> {
  data: T;
  expires: number;
}

/** @deprecated Use the factory's applyContentFixes(path, html). */
export interface ApplyContentFixOptions {
  debug?: boolean;
  baseUrl?: string;
  onApplied?: (fixes: Fix[]) => void;
  onSkipped?: (fixes: SkippedFix[]) => void;
}

/** @deprecated Use Next Metadata. */
export type DofolloMetadataResult = import("next").Metadata;

/** @deprecated Use redirectFor(path) or createRedirectMiddleware. */
export interface DofolloRedirectMatch {
  destination: string;
  match: BrokenLinkFix;
  permanent: boolean;
}

/** @deprecated Use getPageSeo(path), which fails open with empty data. */
export function createEmptyFixes(): DofolloFixes {
  return {
    external_links: [],
    schema: [],
    titles: [],
    h1: [],
    links: [],
    alt_text: [],
    broken_links: [],
  };
}

/** @deprecated The v2 client normalizes API responses automatically. */
export function normalizeFixesShape(fixes?: Partial<DofolloFixes> | GenericFix[] | null): DofolloFixes {
  if (Array.isArray(fixes)) {
    return {
      external_links: fixes.filter((f): f is ExternalLinkFix => f.type === "external_link"),
      meta_description: fixes.filter((f): f is MetadataFix => f.type === "meta_description"),
      canonical: fixes.filter((f): f is MetadataFix => f.type === "canonical"),
      og: fixes.filter((f): f is MetadataFix => f.type === "og"),
      schema: fixes.filter((f): f is SchemaFix => f.type === "schema"),
      titles: fixes.filter((f): f is TitleFix => f.type === "title"),
      h1: fixes.filter((f): f is H1Fix => f.type === "h1"),
      links: fixes.filter((f): f is LinkFix => f.type === "link" || f.type === "internal_link" || f.type === "orphan_link"),
      alt_text: fixes.filter((f): f is AltTextFix => f.type === "alt_text"),
      broken_links: fixes.filter((f): f is BrokenLinkFix => f.type === "broken_link"),
    };
  }

  return {
    external_links: Array.isArray(fixes?.external_links) ? fixes.external_links : [],
    meta_description: fixes?.meta_description ?? [],
    canonical: fixes?.canonical ?? [],
    og: fixes?.og ?? [],
    schema: Array.isArray(fixes?.schema) ? fixes.schema : [],
    titles: Array.isArray(fixes?.titles) ? fixes.titles : [],
    h1: Array.isArray(fixes?.h1) ? fixes.h1 : [],
    links: Array.isArray(fixes?.links) ? fixes.links : [],
    alt_text: Array.isArray(fixes?.alt_text) ? fixes.alt_text : [],
    broken_links: Array.isArray(fixes?.broken_links) ? fixes.broken_links : [],
  };
}
