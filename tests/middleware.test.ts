import { expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { createDofolloRedirectMiddleware, createRedirectMiddleware } from "../src/middleware";

vi.mock("next/server", () => ({ NextResponse: {
  next: () => ({ kind: "next" }),
  redirect: (url: URL, status: number) => ({ kind: "redirect", url: String(url), status }),
} }));

it("redirects using only a cached map", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  try {
    const request = { url: "https://www.example.com/old/?utm_source=x" } as NextRequest;
    expect(await createRedirectMiddleware({ "/old": "/new" })(request, {} as never)).toEqual({ kind: "redirect", url: "https://www.example.com/new", status: 308 });
    expect(fetcher).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it("the deprecated middleware never invokes getFixes", async () => {
  const client = { getFixes: vi.fn() };
  const request = { url: "https://example.com/old", nextUrl: new URL("https://example.com/old") } as unknown as NextRequest;
  expect(await createDofolloRedirectMiddleware(client)(request, {} as never)).toEqual({ kind: "next" });
  expect(client.getFixes).not.toHaveBeenCalled();
});
