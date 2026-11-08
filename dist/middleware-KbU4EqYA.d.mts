import { NextMiddleware } from 'next/server';
import * as next from 'next';

interface SchemaFix extends Fix {
    id: string;
    type: string;
    page_url: string;
    schema_markup: Record<string, unknown>;
    published_at: string;
}
interface TitleFix extends Fix {
    id: string;
    type: string;
    page_url: string;
    current_title: string;
    new_title: string;
    published_at: string;
}
interface H1Fix extends Fix {
    id: string;
    type: string;
    page_url: string;
    current_h1: string;
    new_h1: string;
    published_at: string;
}
interface LinkFix extends Fix {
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
interface AltTextFix extends Fix {
    id: string;
    type: string;
    page_url: string;
    image_url: string;
    current_alt: string;
    new_alt: string;
    published_at: string;
}
interface BrokenLinkFix extends Fix {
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
interface ExternalLinkFix extends Fix {
    page_url: string;
    link_url: string;
    action_type: string;
}
interface MetadataFix extends Fix {
    page_url: string;
    new_description?: string;
    new_canonical?: string;
    robots?: next.Metadata["robots"];
    openGraph?: next.Metadata["openGraph"];
}
/** @deprecated Use the data returned by getPageSeo(path). */
interface DofolloFixes {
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
interface DofolloApiPayload {
    site_id: string;
    generated_at: string;
    fixes: DofolloFixes;
    total?: number;
}
interface Fix {
    id: string;
    type: string;
    source?: "pending" | "published";
    pending_delivery?: boolean;
    status?: string;
    applied_at?: string;
}
interface SkippedFix extends Fix {
    reason: string;
}
/** @deprecated Use factory helpers instead of decoding API responses. */
interface DofolloApiResponse<T> {
    success: boolean;
    data?: T;
}
type GenericFix = SchemaFix | TitleFix | H1Fix | LinkFix | AltTextFix | BrokenLinkFix | ExternalLinkFix | MetadataFix;
/** @deprecated Use getPageSeo(path). */
interface DofolloSiteFixes {
    siteId: string;
    generatedAt: string;
    fixes: DofolloFixes;
}
/** @deprecated Use RankMeRabbitOptions. */
interface DofolloClientOptions {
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
interface DofolloCacheEntry<T> {
    data: T;
    expires: number;
}
/** @deprecated Use the factory's applyContentFixes(path, html). */
interface ApplyContentFixOptions {
    debug?: boolean;
    baseUrl?: string;
    onApplied?: (fixes: Fix[]) => void;
    onSkipped?: (fixes: SkippedFix[]) => void;
}
/** @deprecated Use Next Metadata. */
type DofolloMetadataResult = next.Metadata;
/** @deprecated Use redirectFor(path) or createRedirectMiddleware. */
interface DofolloRedirectMatch {
    destination: string;
    match: BrokenLinkFix;
    permanent: boolean;
}
/** @deprecated Use getPageSeo(path), which fails open with empty data. */
declare function createEmptyFixes(): DofolloFixes;
/** @deprecated The v2 client normalizes API responses automatically. */
declare function normalizeFixesShape(fixes?: Partial<DofolloFixes> | GenericFix[] | null): DofolloFixes;

/** @deprecated Prefer createRankMeRabbit(). Kept for v1 integrations. */
declare class DofolloClient {
    private readonly siteId;
    private readonly apiKey;
    private readonly apiUrl;
    private readonly revalidate;
    private readonly fetcher;
    private readonly debug;
    private readonly onUnauthorized?;
    private latest;
    private readonly validators;
    constructor(options: DofolloClientOptions);
    private endpoint;
    private deliveryKey;
    private log;
    private heartbeat;
    private read;
    private readPending;
    getFixes(): Promise<DofolloSiteFixes | null>;
    /** Cache-only: middleware never fetches or confirms. */
    getCachedFixes(): DofolloSiteFixes | null;
    getFixesForPage(path: string): Promise<DofolloFixes>;
    getSchema(path: string): Promise<SchemaFix[]>;
    getTitle(path: string): Promise<TitleFix>;
    getH1(path: string): Promise<H1Fix>;
    getLinks(path: string): Promise<LinkFix[]>;
    getAltText(path: string): Promise<AltTextFix[]>;
    getBrokenLinks(path: string): Promise<BrokenLinkFix[]>;
    private queue;
    private schedule;
    /** Enqueue only emitted fixes. Reads and middleware never call this. */
    confirmApplied(fixes: Fix[]): Promise<void>;
    /** Page-render misses only. Debounced and attempted at most once per ID/process. */
    confirmSkipped(fixes: SkippedFix[]): Promise<void>;
}

interface DofolloRedirectMiddlewareOptions {
    permanent?: boolean;
}
/** @deprecated Use createRedirectMiddleware with a cached redirect map. */
declare function resolveDofolloRedirect(client: Pick<DofolloClient, "getFixes"> & Partial<Pick<DofolloClient, "getCachedFixes">>, requestUrl: string, options?: DofolloRedirectMiddlewareOptions): Promise<DofolloRedirectMatch | null>;
/** @deprecated Use createRedirectMiddleware. This wrapper performs no network I/O. */
declare function createDofolloRedirectMiddleware(client: Pick<DofolloClient, "getFixes"> & Partial<Pick<DofolloClient, "getCachedFixes">>, options?: DofolloRedirectMiddlewareOptions): NextMiddleware;
/** The caller supplies a cached map, refreshed outside middleware. No reads or confirmations. */
declare function createRedirectMiddleware(redirects: Readonly<Record<string, string>>, options?: DofolloRedirectMiddlewareOptions): NextMiddleware;

export { type ApplyContentFixOptions as A, type BrokenLinkFix as B, DofolloClient as D, type ExternalLinkFix as E, type Fix as F, type GenericFix as G, type H1Fix as H, type LinkFix as L, type MetadataFix as M, type SchemaFix as S, type TitleFix as T, type DofolloMetadataResult as a, type DofolloFixes as b, type DofolloClientOptions as c, type AltTextFix as d, type DofolloApiPayload as e, type DofolloApiResponse as f, type DofolloCacheEntry as g, type DofolloRedirectMatch as h, type DofolloRedirectMiddlewareOptions as i, type DofolloSiteFixes as j, type SkippedFix as k, createDofolloRedirectMiddleware as l, createEmptyFixes as m, createRedirectMiddleware as n, normalizeFixesShape as o, resolveDofolloRedirect as r };
