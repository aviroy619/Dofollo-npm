import { D as DofolloClient, T as TitleFix, a as DofolloMetadataResult, b as DofolloFixes$1, A as ApplyContentFixOptions, L as LinkFix, c as DofolloClientOptions, H as H1Fix, S as SchemaFix, F as Fix } from './middleware-KbU4EqYA.mjs';
export { d as AltTextFix, B as BrokenLinkFix, e as DofolloApiPayload, f as DofolloApiResponse, g as DofolloCacheEntry, h as DofolloRedirectMatch, i as DofolloRedirectMiddlewareOptions, j as DofolloSiteFixes, E as ExternalLinkFix, G as GenericFix, M as MetadataFix, k as SkippedFix, l as createDofolloRedirectMiddleware, m as createEmptyFixes, n as createRedirectMiddleware, o as normalizeFixesShape, r as resolveDofolloRedirect } from './middleware-KbU4EqYA.mjs';
import * as react from 'react';
import { JSX, ReactElement } from 'react';
import { Metadata } from 'next';
import * as next_image from 'next/image';
import { ImageProps } from 'next/image';
import * as next_dist_shared_lib_get_img_props from 'next/dist/shared/lib/get-img-props';
export { PagesSeoHead } from './pages.mjs';
import 'next/server';
import 'react/jsx-runtime';

interface DofolloFixesProps {
    client: Pick<DofolloClient, "getFixesForPage" | "confirmApplied"> & Partial<Pick<DofolloClient, "confirmSkipped">>;
    pageUrl: string;
    html: string;
    as?: keyof JSX.IntrinsicElements;
    className?: string;
    baseUrl?: string;
}
/** @deprecated Use the factory's applyContentFixes(path, html). */
declare function DofolloFixes({ client, pageUrl, html, as, className, baseUrl, }: DofolloFixesProps): Promise<ReactElement>;

interface DofolloHeadProps {
    client: Pick<DofolloClient, "getTitle"> & Partial<Pick<DofolloClient, "getFixesForPage" | "confirmApplied">>;
    pageUrl: string;
    fallbackTitle?: string | null;
    metadata?: Metadata;
}
interface DofolloHeadData {
    title: string | null;
    titleFix: TitleFix | null;
}
/** @deprecated Use getPageSeo(path). */
declare function getDofolloHeadData({ client, pageUrl, fallbackTitle, }: DofolloHeadProps): Promise<DofolloHeadData>;
/** @deprecated Use withSeo(path, metadata). */
declare function getDofolloMetadata(props: DofolloHeadProps): Promise<DofolloMetadataResult>;
/** @deprecated Use withSeo for App Router or PagesSeoHead for Pages Router. */
declare function DofolloHead(props: DofolloHeadProps): Promise<ReactElement | null>;

interface DofolloSchemaProps {
    client: Pick<DofolloClient, "getFixes" | "getSchema"> & Partial<Pick<DofolloClient, "confirmApplied">>;
    pageUrl?: string;
}
/** @deprecated Use RmrJsonLd({ path }). Missing pageUrl now safely emits nothing. */
declare function DofolloSchema({ client, pageUrl, }: DofolloSchemaProps): Promise<ReactElement | null>;

/** @deprecated Prefer page-scoped factory helpers, which share this normalization. */
declare function normalizeUrl(value: string, baseUrl?: string): string;
/** @deprecated Use the factory's page-scoped applyContentFixes. Edits trusted HTML, not a sanitizer. */
declare function applyContentFixes(html: string, fixes: Partial<DofolloFixes$1> | null | undefined, options?: ApplyContentFixOptions): string;
/** @deprecated Render links with applyContentFixes instead of visible suggestions. */
declare function getLinkSuggestions(fixes: Partial<DofolloFixes$1> | null | undefined): LinkFix[];

/** Only supplied RMR fields override application metadata. */
declare function mergeMetadata(base: Metadata, values: Metadata): Metadata;
type RankMeRabbitOptions = Partial<Pick<DofolloClientOptions, "siteId" | "apiKey">> & Omit<DofolloClientOptions, "siteId" | "apiKey">;
/** Server-only configuration: never pass this object or API keys to a Client Component. */
declare function createRankMeRabbit(options?: RankMeRabbitOptions): {
    getPageSeo: (path: string) => Promise<{
        h1: string;
        h1Fix: H1Fix;
        metadata: Metadata;
        schemas: SchemaFix[];
        fixes: DofolloFixes$1;
    }>;
    markApplied: (path: string, kind: "h1") => Promise<void>;
    withSeo: (path: string, base?: Metadata) => Promise<Metadata>;
    RmrJsonLd: ({ path }: {
        path: string;
    }) => Promise<react.FunctionComponentElement<{
        children?: react.ReactNode | undefined;
    }> | null>;
    RmrLayoutJsonLd: ({ resolvePath }: {
        resolvePath: () => string | Promise<string>;
    }) => Promise<react.FunctionComponentElement<{
        children?: react.ReactNode | undefined;
    }> | null>;
    applyContentFixes: (path: string, html: string) => Promise<string>;
    RmrImage: ({ path, ...props }: ImageProps & {
        path: string;
    }) => Promise<react.FunctionComponentElement<Omit<react.DetailedHTMLProps<react.ImgHTMLAttributes<HTMLImageElement>, HTMLImageElement>, "src" | "alt" | "ref" | "srcSet" | "width" | "height" | "loading"> & {
        src: string | next_dist_shared_lib_get_img_props.StaticImport;
        alt: string;
        width?: number | `${number}` | undefined;
        height?: number | `${number}` | undefined;
        fill?: boolean | undefined;
        loader?: next_image.ImageLoader | undefined;
        quality?: number | `${number}` | undefined;
        priority?: boolean | undefined;
        loading?: "eager" | "lazy" | undefined;
        placeholder?: next_dist_shared_lib_get_img_props.PlaceholderValue | undefined;
        blurDataURL?: string | undefined;
        unoptimized?: boolean | undefined;
        overrideSrc?: string | undefined;
        onLoadingComplete?: next_dist_shared_lib_get_img_props.OnLoadingComplete | undefined;
        layout?: string | undefined;
        objectFit?: string | undefined;
        objectPosition?: string | undefined;
        lazyBoundary?: string | undefined;
        lazyRoot?: string | undefined;
    } & react.RefAttributes<HTMLImageElement | null>>>;
    redirectFor: (path: string) => string | null;
    confirm: (fixes: Fix[]) => void;
    getServerSideSeo: (path: string, base?: Metadata) => Promise<{
        metadata: Metadata;
        h1: string;
        h1Fix: H1Fix;
        schemas: SchemaFix[];
        fixes: DofolloFixes$1;
    }>;
};

/** Five-minute replay window. Verify exact raw bytes before JSON decoding. */
declare function verifyWebhookSignature(body: string, header: string | null, secret: string, now?: number): boolean;
declare function createRevalidateRoute({ secret }?: {
    secret?: string;
}): (request: Request) => Promise<Response>;

export { ApplyContentFixOptions, DofolloClient, DofolloClientOptions, DofolloFixes$1 as DofolloFixData, DofolloFixes, type DofolloFixesProps, DofolloHead, type DofolloHeadData, type DofolloHeadProps, DofolloMetadataResult, DofolloSchema, type DofolloSchemaProps, Fix, H1Fix, LinkFix, type RankMeRabbitOptions, SchemaFix, TitleFix, applyContentFixes, createRankMeRabbit, createRevalidateRoute, getDofolloHeadData, getDofolloMetadata, getLinkSuggestions, mergeMetadata, normalizeUrl, verifyWebhookSignature };
