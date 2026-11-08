import { createHmac, timingSafeEqual } from "node:crypto";

/** Five-minute replay window. Verify exact raw bytes before JSON decoding. */
export function verifyWebhookSignature(body: string, header: string | null, secret: string, now = Date.now()): boolean {
  if (!secret || !header) return false;
  const match = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(header);
  if (!match) return false;
  const timestamp = Number(match[1]);
  if (!Number.isSafeInteger(timestamp) || Math.abs(now / 1000 - timestamp) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${match[1]}.${body}`).digest();
  const actual = Buffer.from(match[2], "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createRevalidateRoute({ secret = process.env.RMR_WEBHOOK_SECRET ?? process.env.DOFOLLO_WEBHOOK_SECRET ?? "" }: { secret?: string } = {}) {
  return async function POST(request: Request): Promise<Response> {
    let body: string;
    try { body = await request.text(); } catch { return Response.json({ error: "unreadable body" }, { status: 400 }); }
    if (!verifyWebhookSignature(body, request.headers.get("X-RMR-Signature"), secret)) return Response.json({ error: "invalid signature" }, { status: 401 });
    let payload: { paths: unknown; version: unknown };
    try { payload = JSON.parse(body); } catch { return Response.json({ error: "invalid JSON" }, { status: 400 }); }
    if (!payload || !Array.isArray(payload.paths) || typeof payload.version !== "string" || payload.paths.some(p => typeof p !== "string" || !p.startsWith("/") || p.startsWith("//") || /[?#\u0000-\u001f]/.test(p))) return Response.json({ error: "invalid paths or version" }, { status: 400 });
    try {
      const { revalidateTag, revalidatePath } = await import("next/cache");
      // Next 16 accepts an expiration profile; older versions ignore the extra
      // argument. Immediate expiration prevents serving stale fixes after ACK.
      (revalidateTag as (tag: string, profile?: { expire: number }) => void)("rmr-fixes", { expire: 0 });
      for (const path of new Set(payload.paths as string[])) revalidatePath(path);
      return Response.json({ revalidated: true, version: payload.version });
    } catch { return Response.json({ error: "revalidation failed" }, { status: 503 }); }
  };
}
