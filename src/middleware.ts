import { NextResponse, type NextMiddleware, type NextRequest } from "next/server";

import type { DofolloClient } from "./client";
import type { BrokenLinkFix, DofolloRedirectMatch } from "./types";
import { normalizeUrl, safeHref, urlsMatch } from "./normalise";
import { normalizeFixesShape } from "./types";

export interface DofolloRedirectMiddlewareOptions {
  permanent?: boolean;
}

/** @deprecated Use createRedirectMiddleware with a cached redirect map. */
export async function resolveDofolloRedirect(
  client: Pick<DofolloClient, "getFixes"> & Partial<Pick<DofolloClient, "getCachedFixes">>,
  requestUrl: string,
  options: DofolloRedirectMiddlewareOptions = {},
): Promise<DofolloRedirectMatch | null> {
  try {
  const siteFixes = client.getCachedFixes?.();
  const fixes = siteFixes?.fixes ?? [];
  const normalized = normalizeFixesShape(fixes);
  const match = findBrokenLinkMatch(normalized.broken_links, requestUrl);

  if (!match || !safeHref(match.new_url) || urlsMatch(match.new_url, requestUrl)) {
    return null;
  }

  return {
    destination: match.new_url,
    match,
    permanent: options.permanent ?? true,
  };
  } catch { return null; }
}

/** @deprecated Use createRedirectMiddleware. This wrapper performs no network I/O. */
export function createDofolloRedirectMiddleware(
  client: Pick<DofolloClient, "getFixes"> & Partial<Pick<DofolloClient, "getCachedFixes">>,
  options: DofolloRedirectMiddlewareOptions = {},
): NextMiddleware {
  return async (request: NextRequest) => {
    const redirect = await resolveDofolloRedirect(client, request.nextUrl.toString(), options);

    if (!redirect) {
      return NextResponse.next();
    }

    return NextResponse.redirect(new URL(redirect.destination, request.url), redirect.permanent ? 308 : 307);
  };
}

/** The caller supplies a cached map, refreshed outside middleware. No reads or confirmations. */
export function createRedirectMiddleware(redirects: Readonly<Record<string, string>>, options: DofolloRedirectMiddlewareOptions = {}): NextMiddleware {
  return request => {
    try {
      const entry = Object.entries(redirects).find(([from]) => urlsMatch(from, request.url));
      if (entry && safeHref(entry[1]) && !urlsMatch(entry[1], request.url)) return NextResponse.redirect(new URL(entry[1], request.url), options.permanent === false ? 307 : 308);
    } catch { /* fail open */ }
    return NextResponse.next();
  };
}

function findBrokenLinkMatch(fixes: BrokenLinkFix[], requestUrl: string): BrokenLinkFix | null {
  const normalizedRequestUrl = normalizeUrl(requestUrl);

  for (const fix of fixes) {
    const normalizedBrokenUrl = normalizeUrl(fix.broken_url);

    if (normalizedBrokenUrl === normalizedRequestUrl || urlsMatch(fix.broken_url, requestUrl)) {
      return fix;
    }
  }

  return null;
}
